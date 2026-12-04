using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using RestaurantApi.Controllers;
using RestaurantApi.Dtos;
using RestaurantApi.Models;
using RestaurantApi.Services;
using Xunit;

namespace RestaurantApi.Tests;

public class OperacionWebTests
{
    [Fact]
    public async Task Personal_web_crea_con_adiciones_y_la_clave_evito_duplicado_aun_si_abrio_la_visita()
    {
        using var ctx = TestDb.Crear();
        ctx.Platillos.AddRange(
            new Platillo { Id = 20, Nombre = "Chicha · 9 onz", Categoria = "Tamaños", Precio = 5500 },
            new Platillo { Id = 21, Nombre = "Galleta Oreo · Mr. Chicha", Categoria = "Galletas", Precio = 1500 });
        await ctx.SaveChangesAsync();
        var controller = TestDb.ComoMesero(new PedidosController(ctx, NullLogger<PedidosController>.Instance, TestDb.Inventario(ctx)));
        var solicitud = new CrearPedidoDto { MesaId = 1, DesdeWebPersonal = true, ClaveEnvioQr = Guid.NewGuid(),
            Detalles = { new() { PlatilloId = 20, Cantidad = 1, Adiciones = [21], PrecioEsperado = 7000 } } };
        var creado = Assert.IsType<PedidoDto>(Assert.IsType<CreatedAtActionResult>((await controller.PostPedido(solicitud)).Result).Value);
        Assert.Equal(7000, creado.PorCobrar);
        Assert.Contains("Oreo", Assert.Single(creado.Detalles).Nota);

        var reintento = Assert.IsType<PedidoDto>(Assert.IsType<OkObjectResult>((await controller.PostPedido(solicitud)).Result).Value);
        Assert.Equal(creado.Id, reintento.Id);
        solicitud.ClaveEnvioQr = Guid.NewGuid();
        Assert.IsType<ConflictObjectResult>((await controller.PostPedido(solicitud)).Result);
        Assert.Single(ctx.Pedidos);
    }

    [Fact]
    public async Task Domicilio_externo_registra_referencia_y_liquidacion_sin_contarla_como_efectivo()
    {
        using var ctx = TestDb.Crear();
        var canal = new CanalDomicilio { Nombre = "Rappi", Externo = true };
        ctx.CanalesDomicilio.Add(canal);
        await ctx.SaveChangesAsync();
        var controlador = TestDb.ComoAdmin(new DomiciliosController(ctx, TestDb.Inventario(ctx)));
        var dto = new CreateDomicilioDto { CanalId = canal.Id, ClaveEnvio = Guid.NewGuid(), ReferenciaExterna = "A-102",
            Comision = 3000, CostoEntrega = 1000, CostoEmpaque = 0, CostoEnvio = 0,
            Detalles = { new() { PlatilloId = 1, Cantidad = 1 } } };
        var creado = Assert.IsType<DomicilioResponseDto>(Assert.IsType<CreatedAtActionResult>((await controlador.CreateDomicilio(dto)).Result).Value);
        Assert.Equal("Rappi", creado.CanalNombre);
        Assert.IsType<OkObjectResult>((await controlador.CreateDomicilio(dto)).Result);
        dto.ClaveEnvio = Guid.NewGuid();
        Assert.IsType<ConflictObjectResult>((await controlador.CreateDomicilio(dto)).Result);

        canal.Nombre = "Rappi aliado";
        await ctx.SaveChangesAsync();
        Assert.IsType<NoContentResult>(await controlador.ActualizarEstado(creado.Id, new() { Estado = "Listo" }));
        Assert.IsType<NoContentResult>(await controlador.ActualizarEstado(creado.Id, new() { Estado = "Recogido" }));
        Assert.IsType<NoContentResult>(await controlador.ActualizarEstado(creado.Id, new() { Estado = "Entregado" }));
        var dom = Assert.Single(ctx.Domicilios);
        Assert.Null(dom.FechaLiquidacion);
        Assert.NotNull(dom.FechaRecogida);
        Assert.IsType<NoContentResult>(await controlador.LiquidarCanal(dom.Id, new(21000, 3000, 1000, 0)));
        var cierre = await new ReportesVentas(ctx).CierreAsync(HoraLocal.AhoraColombia().Date);
        Assert.Equal(0, cierre.EfectivoDomicilios);
        Assert.Equal(0, cierre.TotalRecaudado);

        var filas = await new ReporteOperacion(ctx).Consultar(new(null,null,"Liquidacion","Domicilio",canal.Id,null,null,null),
            DateTime.UtcNow.AddHours(-1),DateTime.UtcNow.AddHours(1));
        var fila = Assert.Single(filas);
        Assert.Equal("Rappi", fila.Canal);
        Assert.Equal(21000, fila.Cobrado);
        Assert.Equal(0, fila.PendienteLiquidacion);
        Assert.NotNull(fila.Insumos);
        Assert.NotNull(fila.Contribucion);
    }

    [Fact]
    public async Task Reporte_con_dos_cobros_conserva_un_solo_pedido_y_costos_pendientes()
    {
        using var ctx = TestDb.Crear();
        TestDb.CrearPedidoDirecto(ctx, 1, 2, estado: EstadoPedido.Entregado);
        var pedido = ctx.Pedidos.Single();
        ctx.Pagos.AddRange(new Pago { PedidoId = 1, MetodoPago = MetodoPago.Efectivo, Monto = 10000 },
            new Pago { PedidoId = 1, MetodoPago = MetodoPago.QR, Monto = 12000 });
        pedido.MesaOrigenEnvioId = 2;
        await ctx.SaveChangesAsync();
        var fila = Assert.Single(await new ReporteOperacion(ctx).Consultar(new(null,null,"Cobro","Mesa",null,null,null,null),
            DateTime.UtcNow.AddHours(-1),DateTime.UtcNow.AddHours(1)));
        Assert.Equal(2, fila.Cobros.Count);
        Assert.Equal(22000, fila.Cobrado);
        Assert.Equal(2, fila.MesaOriginal);
        Assert.Equal(1, fila.Mesa);
        Assert.Null(fila.Insumos);
        Assert.Null(fila.Margen);
    }
}
