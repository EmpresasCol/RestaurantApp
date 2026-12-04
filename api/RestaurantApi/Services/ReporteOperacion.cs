using Microsoft.EntityFrameworkCore;
using RestaurantApi.Models;

namespace RestaurantApi.Services;

public sealed record FiltroOperacion(DateTime? Desde, DateTime? Hasta, string? Fecha, string? Tipo, int? CanalId,
    string? Origen, string? Estado, int? UsuarioId);
public sealed record LineaOperacion(string Producto, int Cantidad, decimal Precio, string? Nota, bool Cobrada);
public sealed record FilaOperacion(int Id, string Tipo, DateTime Creada, DateTime? Salida, DateTime? Entrega, string Estado,
    int? MesaOriginal, int? Mesa, int? CanalId, string Canal, string Origen, int UsuarioId, string Responsable,
    decimal Productos, decimal Impuestos, decimal Propina, decimal Envio, decimal Cobrado, decimal Pendiente,
    decimal Liquidado, decimal PendienteLiquidacion, decimal? Insumos, decimal? Comision, decimal? CostoEntrega,
    decimal? Empaque, decimal Reversado, decimal? Margen, decimal? Contribucion,
    IReadOnlyList<LineaOperacion> Lineas, IReadOnlyList<int> Cobros, IReadOnlyList<string> Metodos,
    IReadOnlyDictionary<string, decimal> RecaudoPorMetodo);

public sealed class ReporteOperacion(RestauranteContext ctx)
{
    public async Task<List<FilaOperacion>> Consultar(FiltroOperacion filtro, DateTime inicio, DateTime fin)
    {
        var filas = new List<FilaOperacion>();
        if (filtro.Tipo != "Domicilio" && filtro.CanalId == null && filtro.Fecha != "Liquidacion")
            filas.AddRange(await Mesas(filtro, inicio, fin));
        if (filtro.Tipo != "Mesa")
            filas.AddRange(await Domicilios(filtro, inicio, fin));

        return filas.Where(f => (filtro.Origen == null || f.Origen == filtro.Origen) &&
            (filtro.Estado == null || f.Estado == filtro.Estado) &&
            (filtro.UsuarioId == null || f.UsuarioId == filtro.UsuarioId))
            .OrderByDescending(f => f.Creada).ThenBy(f => f.Tipo).ThenByDescending(f => f.Id).ToList();
    }

    private async Task<List<FilaOperacion>> Mesas(FiltroOperacion filtro, DateTime inicio, DateTime fin)
    {
        var consulta = ctx.Pedidos.AsNoTracking();
        if (filtro.Fecha == "Cobro")
        {
            consulta = consulta.Where(p => ctx.Pagos.Any(c => c.Fecha >= inicio && c.Fecha < fin &&
                (c.PedidoId == p.Id || (c.FacturaId != null && p.Detalles.Any(d => d.FacturaId == c.FacturaId)))));
        }
        else if (filtro.Fecha == "Salida")
            consulta = consulta.Where(p => p.FechaEntrega >= inicio && p.FechaEntrega < fin);
        else
            consulta = consulta.Where(p => p.Fecha >= inicio && p.Fecha < fin);

        var pedidos = await consulta.Include(p => p.Mesa).Include(p => p.Usuario)
            .Include(p => p.Detalles).ThenInclude(d => d.Platillo).ToListAsync();
        var ids = pedidos.Select(p => p.Id).ToArray();
        var facturasIds = pedidos.SelectMany(p => p.Detalles).Select(d => d.FacturaId).OfType<int>().Distinct().ToArray();
        var pagos = await ctx.Pagos.AsNoTracking().Where(p =>
            ids.Contains(p.PedidoId) || (p.FacturaId.HasValue && facturasIds.Contains(p.FacturaId.Value))).ToListAsync();
        facturasIds = facturasIds.Union(pagos.Select(p => p.FacturaId).OfType<int>()).ToArray();
        var facturas = await ctx.Facturas.AsNoTracking().Where(f => facturasIds.Contains(f.Id)).ToDictionaryAsync(f => f.Id);
        var origenIds = pedidos.Select(p => p.MesaOrigenEnvioId).OfType<int>().Distinct().ToArray();
        var numeros = await ctx.Mesas.AsNoTracking().Where(m => origenIds.Contains(m.Id)).ToDictionaryAsync(m => m.Id, m => m.Numero);
        var porFactura = pagos.Where(p => p.FacturaId != null).ToLookup(p => p.FacturaId!.Value);
        var porPedido = pagos.Where(p => p.FacturaId == null).ToLookup(p => p.PedidoId);

        var filas = new List<FilaOperacion>();
        foreach (var p in pedidos)
        {
            var activos = p.Detalles.Where(d => d.Estado != EstadoDetalle.Cancelado).ToList();
            var productos = p.Estado == EstadoPedido.Cancelado ? 0 : activos.Sum(d => Cuentas.Precio(d) * d.Cantidad);
            var cobrado = 0m;
            var impuestos = 0m;
            var propina = 0m;
            var reversado = 0m;
            var registros = new List<Pago>();
            var porMetodo = new Dictionary<string, decimal>();
            void RegistrarMetodos(IEnumerable<Pago> seleccion, decimal proporcion)
            {
                foreach (var pago in seleccion)
                {
                    var metodo = Cuentas.GrupoMetodo(pago.MetodoPago.ToString());
                    porMetodo[metodo] = porMetodo.GetValueOrDefault(metodo) + pago.Monto * proporcion;
                }
            }
            foreach (var grupo in activos.Where(d => d.FacturaId != null).GroupBy(d => d.FacturaId!.Value))
            {
                var importe = grupo.Sum(d => Cuentas.Precio(d) * d.Cantidad);
                if (!facturas.TryGetValue(grupo.Key, out var factura)) continue;
                if (factura.Anulada) { reversado += importe; continue; }
                var porcion = factura.Subtotal != 0 ? importe / factura.Subtotal : 0;
                impuestos += (factura.ValorImpuesto ?? 0) * porcion;
                var seleccion = porFactura[grupo.Key].Where(CobroEnPeriodo).ToArray();
                if (seleccion.Length == 0) continue;
                cobrado += seleccion.Sum(c => c.Monto) * porcion;
                propina += seleccion.Sum(c => c.MontoPropina) * porcion;
                registros.AddRange(seleccion);
                RegistrarMetodos(seleccion, porcion);
            }
            var sueltos = porPedido[p.Id].Where(CobroEnPeriodo).ToArray();
            cobrado += sueltos.Sum(c => c.Monto);
            propina += sueltos.Sum(c => c.MontoPropina);
            registros.AddRange(sueltos);
            RegistrarMetodos(sueltos, 1);
            var margen = p.Estado != EstadoPedido.Cancelado && reversado == 0 && p.CostoInsumos is decimal costo
                ? productos - impuestos - costo : (decimal?)null;
            var numero = p.Mesa?.Numero;
            filas.Add(new(p.Id, "Mesa", p.Fecha, p.FechaEntrega, p.FechaEntrega, p.Estado.ToString(),
                p.MesaOrigenEnvioId is int original ? numeros.GetValueOrDefault(original, numero ?? original) : numero,
                numero, null, "Salón", p.OrigenPedido ?? (p.Usuario?.NombreUsuario == ReportesVentas.UsuarioQR ? "QR" : "App"),
                p.UsuarioId, p.Usuario?.Nombre ?? "", productos - reversado, Math.Round(impuestos, 2), Math.Round(propina, 2), 0,
                Math.Round(cobrado, 2), Cuentas.ConsumoPorCobrar(p), 0, 0, p.CostoInsumos, null, null, null,
                reversado, margen, margen,
                p.Detalles.Select(d => new LineaOperacion(d.Platillo?.Nombre ?? "", d.Cantidad, Cuentas.Precio(d),
                    AdicionPedido.Describir(d), d.FacturaId != null || p.Estado == EstadoPedido.Pagado)).ToList(),
                registros.Select(c => c.Id).Distinct().ToList(),
                porMetodo.Keys.ToList(), porMetodo.ToDictionary(k => k.Key, k => Math.Round(k.Value, 2))));
        }
        return filas;

        bool CobroEnPeriodo(Pago p) => filtro.Fecha != "Cobro" || (p.Fecha >= inicio && p.Fecha < fin);
    }

    private async Task<List<FilaOperacion>> Domicilios(FiltroOperacion filtro, DateTime inicio, DateTime fin)
    {
        var consulta = ctx.Domicilios.AsNoTracking();
        if (filtro.CanalId is int canalId) consulta = consulta.Where(d => d.CanalId == canalId);
        consulta = filtro.Fecha switch
        {
            "Liquidacion" => consulta.Where(d => d.FechaLiquidacion >= inicio && d.FechaLiquidacion < fin),
            "Cobro" => consulta.Where(d => !d.CanalExterno && d.FechaEntrega >= inicio && d.FechaEntrega < fin ||
                d.CanalExterno && d.FechaLiquidacion >= inicio && d.FechaLiquidacion < fin),
            "Salida" => consulta.Where(d => d.FechaRecogida >= inicio && d.FechaRecogida < fin),
            _ => consulta.Where(d => d.FechaPedido >= inicio && d.FechaPedido < fin)
        };
        var domicilios = await consulta.Include(d => d.UsuarioCreador).Include(d => d.Detalles).ThenInclude(d => d.Platillo).ToListAsync();
        var ids = domicilios.Select(d => d.Id).ToArray();
        var facturas = (await ctx.Facturas.AsNoTracking().Where(f => f.DomicilioId != null &&
            ids.Contains(f.DomicilioId.Value)).OrderByDescending(f => f.Id).ToListAsync()).ToLookup(f => f.DomicilioId);

        return domicilios.Select(d =>
        {
            var factura = facturas[d.Id].FirstOrDefault(f => !f.Anulada);
            var reversado = factura == null && facturas[d.Id].Any();
            var entregado = d.Estado == "Entregado" && !reversado;
            var vigente = !reversado && d.Estado != "Cancelado";
            var productos = vigente ? d.Subtotal : 0;
            var envio = vigente ? d.CostoEnvio : 0;
            var impuesto = factura?.ValorImpuesto ?? 0;
            var margen = vigente && d.CostoInsumos is decimal costo ? productos - impuesto - costo : (decimal?)null;
            var aporte = margen is decimal m && (!d.CanalExterno || d.Comision.HasValue) &&
                d.CostoEntrega is decimal entrega && d.CostoEmpaque is decimal empaque
                ? m + envio - (d.Comision ?? 0) - entrega - empaque : (decimal?)null;
            var liquidado = entregado ? d.MontoLiquidado ?? 0 : 0;
            var cobrado = entregado ? d.CanalExterno ? liquidado : productos + envio : 0;
            return new FilaOperacion(d.Id, "Domicilio", d.FechaPedido, d.FechaRecogida, d.FechaEntrega, d.Estado,
                null, null, d.CanalId, d.CanalNombre ?? "Sin canal registrado", d.OrigenPedido, d.UsuarioCreadorId,
                d.UsuarioCreador?.Nombre ?? "", productos, impuesto, 0, envio, cobrado,
                !entregado && vigente ? productos + envio : 0, liquidado,
                d.CanalExterno && entregado && d.FechaLiquidacion == null ? Math.Max(0, productos + envio - (d.Comision ?? 0)) : 0,
                d.CostoInsumos, d.Comision, d.CostoEntrega, d.CostoEmpaque, reversado ? d.Subtotal + d.CostoEnvio : 0, margen, aporte,
                d.Detalles.Select(l => new LineaOperacion(l.Platillo?.Nombre ?? "", l.Cantidad, l.PrecioUnitario,
                    AdicionPedido.Describir(l), entregado)).ToList(), [],
                cobrado > 0 ? [d.CanalExterno ? "Liquidación externa" : Cuentas.GrupoMetodo(d.MetodoPago)] : [],
                cobrado > 0 ? new Dictionary<string, decimal> { [d.CanalExterno ? "Liquidación externa" : Cuentas.GrupoMetodo(d.MetodoPago)] = cobrado }
                    : new Dictionary<string, decimal>());
        }).ToList();
    }
}
