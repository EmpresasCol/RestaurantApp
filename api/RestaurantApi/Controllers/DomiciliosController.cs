using System.Text.Json;
// api/RestaurantApi/Controllers/DomiciliosController.cs
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RestaurantApi.Models;
using RestaurantApi.Dtos;
using RestaurantApi.Services;

namespace RestaurantApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = "Administrador,Caja,Cocina,Mesero")]
    public class DomiciliosController : ControllerBase
    {
        private const int CantidadMaximaPorLinea = 100;
        private static readonly string[] EstadosActivos = { "EnPreparacion", "Listo", "Recogido", "EnCamino" };

        private readonly RestauranteContext _context;
        private readonly IInventarioService _inventarioService;

        public DomiciliosController(RestauranteContext context, IInventarioService inventarioService)
        {
            _context = context;
            _inventarioService = inventarioService;
        }

        private IQueryable<Domicilio> Consulta() => _context.Domicilios.AsNoTracking()
            .Include(d => d.Cliente).Include(d => d.Direccion).Include(d => d.UsuarioCreador)
            .Include(d => d.Domiciliario).Include(d => d.Detalles).ThenInclude(d => d.Platillo);

        public record LiquidarCanalDto(decimal Monto, decimal? Comision, decimal? CostoEntrega, decimal? CostoEmpaque);

        [HttpPut("{id:int}/liquidacion-canal")]
        [Authorize(Roles = "Administrador,Caja")]
        public async Task<IActionResult> LiquidarCanal(int id, LiquidarCanalDto dto)
        {
            if (dto.Monto < 0 || dto.Comision < 0 || dto.CostoEntrega < 0 || dto.CostoEmpaque < 0)
                return BadRequest(new { message = "Los importes de liquidación deben ser positivos o cero." });
            var domicilio = await _context.Domicilios.FindAsync(id);
            if (domicilio == null) return NotFound();
            if (!domicilio.CanalExterno || domicilio.Estado != "Entregado")
                return Conflict(new { message = "Solo se liquidan entregas de canales externos." });
            domicilio.MontoLiquidado = dto.Monto;
            domicilio.Comision = dto.Comision ?? domicilio.Comision;
            domicilio.CostoEntrega = dto.CostoEntrega ?? domicilio.CostoEntrega;
            domicilio.CostoEmpaque = dto.CostoEmpaque ?? domicilio.CostoEmpaque;
            domicilio.FechaLiquidacion ??= DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        // GET: api/domicilios
        [HttpGet]
        public async Task<ActionResult<IEnumerable<DomicilioResponseDto>>> GetDomicilios()
        {
            var domicilios = await Consulta()
                .OrderByDescending(d => d.FechaPedido)
                .ToListAsync();

            return Ok(await ConFacturaAsync(domicilios.Select(AResponseDto).ToList()));
        }

        // GET: api/domicilios/activos
        /// <summary>Domicilios en curso: en preparación, listos, recogidos o en camino.</summary>
        [HttpGet("activos")]
        public async Task<ActionResult<IEnumerable<DomicilioResponseDto>>> GetDomiciliosActivos()
        {
            var domicilios = await Consulta()
                .Where(d => EstadosActivos.Contains(d.Estado))
                .OrderBy(d => d.FechaPedido)
                .ToListAsync();

            return Ok(await ConFacturaAsync(domicilios.Select(AResponseDto).ToList()));
        }

        // GET: api/domicilios/{id}
        [HttpGet("{id}")]
        public async Task<ActionResult<DomicilioResponseDto>> GetDomicilio(int id)
        {
            var domicilio = await Consulta()
                .Where(d => d.Id == id)
                .FirstOrDefaultAsync();

            if (domicilio == null)
                return NotFound(new { message = "Domicilio no encontrado" });

            return Ok((await ConFacturaAsync(new List<DomicilioResponseDto> { AResponseDto(domicilio) }))[0]);
        }

        // GET: api/domicilios/hoy
        /// <summary>Todo lo del día (hora de Colombia) más lo que sigue en curso de días anteriores.</summary>
        [HttpGet("hoy")]
        public async Task<ActionResult<IEnumerable<DomicilioResponseDto>>> GetDomiciliosHoy()
        {
            var hoy = HoraLocal.InicioDeHoyUtc();
            var domicilios = await Consulta()
                .Where(d => d.FechaPedido >= hoy || EstadosActivos.Contains(d.Estado) ||
                    (d.CanalExterno && d.Estado == "Entregado" && d.FechaLiquidacion == null))
                .OrderByDescending(d => d.FechaPedido)
                .ToListAsync();

            return Ok(await ConFacturaAsync(domicilios.Select(AResponseDto).ToList()));
        }

        // POST: api/domicilios
        [HttpPost]
        [Authorize(Roles = "Administrador,Caja,Mesero")]
        public async Task<ActionResult<DomicilioResponseDto>> CreateDomicilio([FromBody] CreateDomicilioDto dto)
        {
            var usuario = QproClaims.IdUsuario(HttpContext?.User);
            var clave = dto.ClaveEnvio?.ToString();
            if (clave != null && usuario != null)
            {
                var previo = await Consulta().FirstOrDefaultAsync(d => d.UsuarioCreadorId == usuario && d.ClaveEnvio == clave);
                if (previo != null) return Ok(AResponseDto(previo));
            }
            var canal = dto.CanalId is int idCanal ? await _context.CanalesDomicilio.FindAsync(idCanal) : null;
            if (dto.CanalId != null && canal?.Activo != true)
                return BadRequest(new { message = "Selecciona un canal de domicilio activo." });
            var externo = canal?.Externo == true;
            var referencia = string.IsNullOrWhiteSpace(dto.ReferenciaExterna) ? null : dto.ReferenciaExterna.Trim();
            if (referencia?.Length > 100 || dto.Comision < 0 || dto.CostoEntrega < 0 || dto.CostoEmpaque < 0 ||
                dto.NotasInternas?.Length > 500 || dto.NotasCliente?.Length > 500)
                return BadRequest(new { message = "Revisa la referencia y los costos del domicilio." });
            if (referencia != null && await _context.Domicilios.AnyAsync(d => d.CanalId == dto.CanalId && d.ReferenciaExterna == referencia))
                return Conflict(new { message = "Ya se registró esta referencia en el canal seleccionado." });

            if (dto.Detalles == null || dto.Detalles.Count == 0)
                return BadRequest(new { message = "El domicilio debe incluir al menos un platillo" });

            if (dto.Detalles.Any(d => d.Cantidad <= 0 || d.Cantidad > CantidadMaximaPorLinea))
                return BadRequest(new { message = $"La cantidad de cada platillo debe estar entre 1 y {CantidadMaximaPorLinea}" });

            if (dto.CostoEnvio < 0)
                return BadRequest(new { message = "El costo de envío no puede ser negativo" });

            var metodoPago = string.IsNullOrWhiteSpace(dto.MetodoPago) ? "Efectivo" : Entregas.Normalizar(dto.MetodoPago);
            if (metodoPago == null)
                return BadRequest(new { message = "Método de pago inválido" });

            if (!externo && !await _context.Clientes.AnyAsync(c => c.Id == dto.ClienteId))
                return BadRequest(new { message = "Cliente no encontrado" });

            if (!externo && !await _context.Direcciones.AnyAsync(d => d.Id == dto.DireccionId && d.ClienteId == dto.ClienteId))
                return BadRequest(new { message = "Dirección no encontrada para el cliente" });

            // Quien crea el domicilio es el usuario del token, no el que diga el cuerpo.
            var usuarioCreadorId = QproClaims.IdUsuario(HttpContext?.User) ?? dto.UsuarioCreadorId;
            if (!await _context.Usuarios.AnyAsync(u => u.Id == usuarioCreadorId))
                return BadRequest(new { message = "Usuario creador no válido" });

            if (dto.Detalles.Count > PedidosController.MaximoLineas ||
                dto.Detalles.Any(d => d.Nota?.Length > PedidosController.MaximoNota || d.Adiciones?.Count > PedidosController.MaximoLineas || d.Incluidas?.Count > 3))
                return BadRequest(new { message = "Revisa la cantidad de líneas y las indicaciones." });
            var platilloIds = dto.Detalles.SelectMany(d => (d.Adiciones ?? []).Concat(d.Incluidas ?? []).Append(d.PlatilloId))
                .Distinct().ToList();
            var platillos = await _context.Platillos
                .Where(p => platilloIds.Contains(p.Id) && p.Activo)
                .ToDictionaryAsync(p => p.Id);

            var faltantes = platilloIds.Except(platillos.Keys).ToList();
            if (faltantes.Count > 0)
                return BadRequest(new { message = $"Platillo(s) que no existen o ya no están en la carta: {string.Join(", ", faltantes)}" });

            var detalles = new List<DomicilioDetalle>();
            foreach (var entrada in dto.Detalles)
            {
                var variante = platillos[entrada.PlatilloId];
                AdicionPedido[] opciones = [];
                if (canal != null)
                {
                    var invalida = PersonalizacionCartaQr.Validar(entrada, variante, platillos, out opciones);
                    if (invalida != null) return BadRequest(new { message = invalida });
                }
                var precio = variante.Precio + opciones.Sum(o => o.Precio);
                if (entrada.PrecioEsperado is decimal esperado && precio != esperado)
                    return Conflict(new { message = $"Cambió el precio de {variante.Nombre}. Revisa el pedido." });

                detalles.Add(new DomicilioDetalle
                {
                    PlatilloId = variante.Id, Cantidad = entrada.Cantidad, PrecioUnitario = precio,
                    Subtotal = precio * entrada.Cantidad, Nota = entrada.Nota ?? "",
                    AdicionesJson = opciones.Length == 0 ? null : JsonSerializer.Serialize(opciones)
                });
            }

            await using var tx = await _context.Database.BeginTransactionAsync();
            var sinStock = await _inventarioService.VerificarStockDomicilioAsync(0, detalles.SelectMany(AdicionPedido.ParaInventario));
            if (sinStock != null) return BadRequest(new { message = sinStock });

            var subtotal = detalles.Sum(d => d.Subtotal);
            var errorPago = ValidarPagaCon(externo ? null : dto.PagaCon, metodoPago, externo || dto.PagadoAnticipado, subtotal + dto.CostoEnvio);
            if (errorPago != null)
                return BadRequest(new { message = errorPago });

            // Domicilio y detalles en un solo SaveChanges.
            var domicilio = new Domicilio
            {
                ClienteId = externo ? null : dto.ClienteId,
                DireccionId = externo ? null : dto.DireccionId,
                CanalId = canal?.Id, CanalNombre = canal?.Nombre, CanalExterno = externo,
                ReferenciaExterna = referencia, ClaveEnvio = clave,
                Comision = dto.Comision, CostoEntrega = dto.CostoEntrega, CostoEmpaque = dto.CostoEmpaque,
                OrigenPedido = canal == null ? "Admin" : "Web",
                FechaPedido = DateTime.UtcNow,
                Estado = "EnPreparacion",
                Subtotal = subtotal,
                CostoEnvio = dto.CostoEnvio,
                Total = subtotal + dto.CostoEnvio,
                MetodoPago = metodoPago,
                PagadoAnticipado = externo || dto.PagadoAnticipado,
                PagaCon = !externo && metodoPago == "Efectivo" && !dto.PagadoAnticipado ? dto.PagaCon : null,
                NotasCliente = dto.NotasCliente ?? "",
                NotasInternas = dto.NotasInternas ?? "",
                UsuarioCreadorId = usuarioCreadorId,
                FechaEstimadaEntrega = DateTime.UtcNow.AddMinutes(30),
                Detalles = detalles
            };

            _context.Domicilios.Add(domicilio);
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                await tx.RollbackAsync();
                await tx.DisposeAsync();
                _context.ChangeTracker.Clear();
                var repetido = clave == null ? null : await Consulta().FirstOrDefaultAsync(d => d.ClaveEnvio == clave && d.UsuarioCreadorId == usuarioCreadorId);
                if (repetido != null) return Ok(AResponseDto(repetido));
                if (referencia != null && await _context.Domicilios.AnyAsync(d => d.CanalId == dto.CanalId && d.ReferenciaExterna == referencia))
                    return Conflict(new { message = "Ya se registró esta referencia en el canal seleccionado." });
                throw;
            }

            var inventario = await _inventarioService.DescontarStockPorDomicilioAsync(domicilio.Id);
            if (!inventario.Exitoso) return Conflict(new { message = inventario.Mensaje });
            await tx.CommitAsync();

            var domicilioCreado = await Consulta()
                .Where(d => d.Id == domicilio.Id)
                .FirstAsync();

            return CreatedAtAction(nameof(GetDomicilio), new { id = domicilio.Id }, AResponseDto(domicilioCreado));
        }

        // PUT: api/domicilios/{id}/preparar
        /// <summary>
        /// La cocina empieza el domicilio (como "Empezar a preparar" en los pedidos de mesa).
        /// Desde ahí el cliente ya no lo edita desde su enlace de seguimiento.
        /// </summary>
        [HttpPut("{id}/preparar")]
        [Authorize(Roles = "Administrador,Cocina")]
        public async Task<IActionResult> Preparar(int id)
        {
            var domicilio = await _context.Domicilios.FindAsync(id);
            if (domicilio == null)
                return NotFound(new { message = "Domicilio no encontrado" });
            if (domicilio.Estado != "EnPreparacion")
                return Conflict(new { message = $"Un domicilio {domicilio.Estado} ya no se empieza a preparar" });

            domicilio.InicioPreparacion ??= DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        // PUT: api/domicilios/{id}/estado
        /// <summary>
        /// Cocina: Listo. Caja o administrador: Entregado (cobrado en caja o sin domiciliario,
        /// con el método con que pagó de verdad) o Cancelado (con motivo). Recogido y En camino
        /// son del domiciliario desde la app.
        /// </summary>
        [HttpPut("{id}/estado")]
        public async Task<IActionResult> ActualizarEstado(int id, [FromBody] ActualizarEstadoDto dto)
        {
            var domicilio = await _context.Domicilios.FindAsync(id);

            if (domicilio == null)
                return NotFound(new { message = "Domicilio no encontrado" });

            if (string.IsNullOrWhiteSpace(dto.Estado) || !EstadosPedido.EsEstadoDomicilio(dto.Estado) || (dto.Estado == "Recogido" && !domicilio.CanalExterno))
                return BadRequest(new { message = "Estado inválido" });

            if (!EstadosPedido.PuedeCambiarDomicilio(domicilio.Estado, dto.Estado))
                return Conflict(new { message = $"No se puede pasar un domicilio de {domicilio.Estado} a {dto.Estado}" });

            if (domicilio.Estado == dto.Estado)
                return NoContent();

            // La cocina prepara; entregar y cancelar son de caja o del administrador.
            if (dto.Estado is "Listo" or "EnPreparacion" && !(User.IsInRole("Administrador") || User.IsInRole("Cocina")))
                return Forbid();
            if (!(User.IsInRole("Administrador") || User.IsInRole("Caja") || User.IsInRole("Mesero")) && dto.Estado is not ("Listo" or "EnPreparacion"))
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "La cocina solo marca el domicilio listo" });

            try
            {
                if (dto.Estado == "Entregado")
                {
                    var error = await Entregas.EntregarAsync(_context, domicilio, dto.MetodoPago, null, cobradoEnCaja: true);
                    if (error != null)
                        return BadRequest(new { message = error });
                }
                else
                {
                    domicilio.Estado = dto.Estado;
                    if (dto.Estado is "Recogido" or "EnCamino") domicilio.FechaRecogida ??= DateTime.UtcNow;
                    if (dto.Estado == "Listo")
                        domicilio.InicioPreparacion ??= DateTime.UtcNow;
                    if (dto.Estado == "Cancelado")
                    {
                        var motivo = string.IsNullOrWhiteSpace(dto.Motivo) ? "sin motivo" : dto.Motivo.Trim();
                        domicilio.NotasInternas = string.Join(" · ", new[] { domicilio.NotasInternas, $"Cancelado: {motivo}" }
                            .Where(n => !string.IsNullOrWhiteSpace(n)));
                    }
                    await _context.SaveChangesAsync();
                }
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(new { message = "El domicilio cambió mientras lo editabas. Recarga e intenta de nuevo." });
            }

            if (dto.Estado == "Cancelado")
                await _inventarioService.RevertirStockPorDomicilioAsync(id);
            else
                await _inventarioService.DescontarStockPorDomicilioAsync(id);

            return NoContent();
        }

        // PUT: api/domicilios/{id}/domiciliario
        /// <summary>
        /// Asigna el domicilio a un domiciliario (o lo devuelve a la bolsa común) antes de que lo
        /// recojan: el domiciliario lo ve en "Mis entregas" desde que está en cocina.
        /// </summary>
        [HttpPut("{id}/domiciliario")]
        [Authorize(Roles = "Administrador,Caja")]
        public async Task<IActionResult> AsignarDomiciliario(int id, [FromBody] AsignarDomiciliarioDto dto)
        {
            var domicilio = await _context.Domicilios.FindAsync(id);
            if (domicilio?.CanalExterno == true) return BadRequest(new { message = "El repartidor lo gestiona el canal externo." });

            if (domicilio == null)
                return NotFound(new { message = "Domicilio no encontrado" });
            if (domicilio.Estado is not ("EnPreparacion" or "Listo"))
                return Conflict(new { message = "Ya salió del restaurante: no se puede reasignar" });

            if (dto.DomiciliarioId is { } domiciliarioId
                && !await _context.Usuarios.AnyAsync(u => u.Id == domiciliarioId && u.Rol == RolUsuario.Domiciliario && u.Activo))
                return BadRequest(new { message = "Ese usuario no es un domiciliario activo" });

            domicilio.DomiciliarioId = dto.DomiciliarioId;
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(new { message = "Otro domiciliario lo tomó primero. Recarga e intenta de nuevo." });
            }
            return NoContent();
        }

        // PUT: api/domicilios/{id}/metodo-pago
        [HttpPut("{id}/metodo-pago")]
        [Authorize(Roles = "Administrador,Caja")]
        public async Task<IActionResult> ActualizarMetodoPago(int id, [FromBody] ActualizarMetodoPagoDto dto)
        {
            var domicilio = await _context.Domicilios.FindAsync(id);

            if (domicilio == null)
                return NotFound(new { message = "Domicilio no encontrado" });

            if (domicilio.Estado is "Entregado" or "Cancelado")
                return Conflict(new { message = "Ya se cerró: su factura no se reescribe" });

            var metodo = Entregas.Normalizar(dto.MetodoPago);
            if (metodo == null)
                return BadRequest(new { message = "Método de pago inválido" });

            var errorPago = ValidarPagaCon(dto.PagaCon, metodo, dto.PagadoAnticipado, domicilio.Subtotal + domicilio.CostoEnvio);
            if (errorPago != null)
                return BadRequest(new { message = errorPago });

            domicilio.MetodoPago = metodo;
            domicilio.PagadoAnticipado = dto.PagadoAnticipado;
            domicilio.PagaCon = metodo == "Efectivo" && !dto.PagadoAnticipado ? dto.PagaCon : null;

            await _context.SaveChangesAsync();

            return NoContent();
        }

        // GET: api/domicilios/domiciliarios
        /// <summary>Domiciliarios activos, para asignarles domicilios.</summary>
        [HttpGet("domiciliarios")]
        [Authorize(Roles = "Administrador,Caja")]
        public async Task<ActionResult<IEnumerable<object>>> GetDomiciliarios()
            => await _context.Usuarios.AsNoTracking()
                .Where(u => u.Rol == RolUsuario.Domiciliario && u.Activo)
                .OrderBy(u => u.Nombre)
                .Select(u => new { u.Id, u.Nombre })
                .ToListAsync();

        // GET: api/domicilios/liquidaciones
        /// <summary>Efectivo que cada domiciliario cobró y no ha entregado en caja.</summary>
        [HttpGet("liquidaciones")]
        [Authorize(Roles = "Administrador,Caja")]
        public async Task<ActionResult<IEnumerable<LiquidacionPendienteDto>>> GetLiquidaciones()
        {
            var pendientes = await _context.Domicilios.AsNoTracking()
                .Include(d => d.Domiciliario)
                .Where(d => d.Estado == "Entregado" && d.MetodoPago == "Efectivo" && !d.PagadoAnticipado
                            && d.FechaLiquidacion == null && d.DomiciliarioId != null)
                .ToListAsync();

            return pendientes
                .GroupBy(d => d.DomiciliarioId!.Value)
                .Select(g => new LiquidacionPendienteDto
                {
                    DomiciliarioId = g.Key,
                    Nombre = g.First().Domiciliario?.Nombre ?? $"Domiciliario #{g.Key}",
                    Entregas = g.Count(),
                    Total = g.Sum(d => d.Subtotal + d.CostoEnvio),
                    Domicilios = g.Select(d => d.Id).OrderBy(x => x).ToList()
                })
                .OrderByDescending(l => l.Total)
                .ToList();
        }

        // POST: api/domicilios/liquidaciones/{domiciliarioId}
        /// <summary>La caja recibe del domiciliario el efectivo de sus entregas: entra al cuadre del día.</summary>
        [HttpPost("liquidaciones/{domiciliarioId}")]
        [Authorize(Roles = "Administrador,Caja")]
        public async Task<ActionResult<LiquidacionPendienteDto>> Liquidar(int domiciliarioId)
        {
            var pendientes = await _context.Domicilios
                .Include(d => d.Domiciliario)
                .Where(d => d.DomiciliarioId == domiciliarioId && d.Estado == "Entregado" && d.MetodoPago == "Efectivo"
                            && !d.PagadoAnticipado && d.FechaLiquidacion == null)
                .ToListAsync();
            if (pendientes.Count == 0)
                return NotFound(new { message = "Este domiciliario no tiene efectivo por entregar" });

            var ahora = DateTime.UtcNow;
            foreach (var d in pendientes) d.FechaLiquidacion = ahora;
            await _context.SaveChangesAsync();

            return new LiquidacionPendienteDto
            {
                DomiciliarioId = domiciliarioId,
                Nombre = pendientes[0].Domiciliario?.Nombre ?? $"Domiciliario #{domiciliarioId}",
                Entregas = pendientes.Count,
                Total = pendientes.Sum(d => d.Subtotal + d.CostoEnvio),
                Domicilios = pendientes.Select(d => d.Id).OrderBy(x => x).ToList()
            };
        }

        // GET: api/domicilios/{id}/comprobante
        [HttpGet("{id}/comprobante")]
        [Authorize(Roles = "Administrador,Caja")]
        public async Task<IActionResult> GetComprobante(int id)
        {
            var comprobante = await _context.Domicilios.Where(d => d.Id == id).Select(d => d.ComprobantePago).FirstOrDefaultAsync();
            if (comprobante == null)
                return NotFound(new { message = "Este domicilio no tiene comprobante" });
            return Ok(new { comprobante });
        }

        // GET: api/domicilios/estadisticas/hoy
        [HttpGet("estadisticas/hoy")]
        public async Task<ActionResult<EstadisticasDomiciliosDto>> GetEstadisticasHoy()
        {
            var hoy = HoraLocal.InicioDeHoyUtc();
            var manana = hoy.AddDays(1);

            var domiciliosHoy = await _context.Domicilios
                .Where(d => d.FechaPedido >= hoy && d.FechaPedido < manana)
                .ToListAsync();

            var porLiquidar = await _context.Domicilios.AsNoTracking()
                .Where(d => d.Estado == "Entregado" && d.MetodoPago == "Efectivo" && !d.PagadoAnticipado
                            && d.FechaLiquidacion == null && d.DomiciliarioId != null)
                .SumAsync(d => d.Subtotal + d.CostoEnvio);

            var estadisticas = new EstadisticasDomiciliosDto
            {
                TotalDomicilios = domiciliosHoy.Count,
                PorEmpezar = domiciliosHoy.Count(d => d.Estado == "EnPreparacion" && d.InicioPreparacion == null),
                EnPreparacion = domiciliosHoy.Count(d => d.Estado == "EnPreparacion"),
                Listo = domiciliosHoy.Count(d => d.Estado == "Listo"),
                EnCamino = domiciliosHoy.Count(d => d.Estado == "EnCamino" || d.Estado == "Recogido"),
                Entregados = domiciliosHoy.Count(d => d.Estado == "Entregado"),
                Cancelados = domiciliosHoy.Count(d => d.Estado == "Cancelado"),
                TotalVentas = domiciliosHoy.Where(d => d.Estado == "Entregado").Sum(d => d.Subtotal + d.CostoEnvio),
                EfectivoPorLiquidar = porLiquidar
            };

            return Ok(estadisticas);
        }

        /// <summary>En efectivo, el billete del cliente debe alcanzar para el total.</summary>
        private static string? ValidarPagaCon(decimal? pagaCon, string metodo, bool pagadoAnticipado, decimal total)
        {
            if (pagaCon == null || metodo != "Efectivo" || pagadoAnticipado) return null;
            return pagaCon < total ? $"Con {Cuentas.Pesos(pagaCon)} no alcanza para el total de {Cuentas.Pesos(total)}" : null;
        }

        /// <summary>Número de la factura de los domicilios entregados.</summary>
        private async Task<List<DomicilioResponseDto>> ConFacturaAsync(List<DomicilioResponseDto> domicilios)
        {
            var ids = domicilios.Where(d => d.Estado == "Entregado").Select(d => (int?)d.Id).ToList();
            if (ids.Count == 0) return domicilios;
            var numeros = await _context.Facturas.AsNoTracking()
                .Where(f => ids.Contains(f.DomicilioId))
                .ToDictionaryAsync(f => f.DomicilioId!.Value, f => f.NumeroFactura);
            foreach (var d in domicilios) d.NumeroFactura = numeros.GetValueOrDefault(d.Id);
            return domicilios;
        }

        private static DomicilioResponseDto AResponseDto(Domicilio d) => new()
        {
            Id = d.Id,
            ClienteId = d.ClienteId ?? 0,
            ClienteNombre = d.Cliente?.Nombre ?? d.CanalNombre ?? "Domicilio",
            ClienteTelefono = d.Cliente?.Telefono ?? "",
            DireccionId = d.DireccionId ?? 0,
            DireccionCompleta = d.Direccion?.DireccionCompleta ?? "",
            Barrio = d.Direccion?.Barrio ?? "",
            ReferenciasAdicionales = d.Direccion?.ReferenciasAdicionales ?? "",
            FechaPedido = d.FechaPedido,
            Estado = d.Estado,
            Subtotal = d.Subtotal,
            CostoEnvio = d.CostoEnvio,
            Total = d.Total,
            MetodoPago = d.MetodoPago,
            PagadoAnticipado = d.PagadoAnticipado,
            NotasCliente = d.NotasCliente ?? "",
            NotasInternas = d.NotasInternas ?? "",
            UsuarioCreadorId = d.UsuarioCreadorId,
            UsuarioCreadorNombre = d.UsuarioCreador.Nombre,
            DomiciliarioId = d.DomiciliarioId,
            DomiciliarioNombre = d.Domiciliario != null ? d.Domiciliario.Nombre : null,
            FechaEstimadaEntrega = d.FechaEstimadaEntrega,
            FechaEntrega = d.FechaEntrega,
            FechaRecogida = d.FechaRecogida,
            FechaLiquidacion = d.FechaLiquidacion,
            CocinaEmpezo = d.Estado != "EnPreparacion" || d.InicioPreparacion != null,
            PagaCon = d.PagaCon,
            Cambio = d.MetodoPago == "Efectivo" && !d.PagadoAnticipado && d.PagaCon != null && d.PagaCon >= d.Subtotal + d.CostoEnvio
                ? d.PagaCon - (d.Subtotal + d.CostoEnvio)
                : null,
            TieneComprobante = d.ComprobantePago != null,
            OrigenPedido = d.OrigenPedido,
            CanalId = d.CanalId, CanalNombre = d.CanalNombre, CanalExterno = d.CanalExterno,
            ReferenciaExterna = d.ReferenciaExterna, MontoLiquidado = d.MontoLiquidado,
            PorLiquidar = d.Estado == "Entregado" && d.MetodoPago == "Efectivo" && !d.PagadoAnticipado
                          && d.FechaLiquidacion == null && d.DomiciliarioId != null,
            Detalles = d.Detalles.Select(dd => new DomicilioDetalleDto
            {
                Id = dd.Id,
                PlatilloId = dd.PlatilloId,
                PlatilloNombre = dd.Platillo.Nombre,
                Cantidad = dd.Cantidad,
                PrecioUnitario = dd.PrecioUnitario,
                Subtotal = dd.Subtotal,
                Nota = AdicionPedido.Describir(dd) ?? ""
            }).ToList()
        };
    }
}
