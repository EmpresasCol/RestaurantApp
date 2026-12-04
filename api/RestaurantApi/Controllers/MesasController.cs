// api/RestaurantApi/Controllers/MesasController.cs
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using RestaurantApi.Models;
using RestaurantApi.Dtos;
using RestaurantApi.Services;

namespace RestaurantApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class MesasController : ControllerBase
    {
        private readonly RestauranteContext _context;

        public MesasController(RestauranteContext context)
        {
            _context = context;
        }

        /// <summary>96 bits al azar en hexadecimal: imposible de adivinar a partir de otra mesa.</summary>
        public static string NuevoCodigo() => Convert.ToHexString(RandomNumberGenerator.GetBytes(12)).ToLowerInvariant();

        private bool EsAdmin => QproClaims.EsAdministrador(HttpContext?.User);

        // Solo el administrador recibe el código del QR (lo necesita para imprimirlo).
        private MesaDto ADto(Mesa m) => new()
        {
            Id = m.Id,
            Numero = m.Numero,
            Estado = m.Estado.ToString(),
            CodigoQR = EsAdmin ? m.CodigoQR : null
        };

        [HttpGet]
        public async Task<ActionResult<IEnumerable<MesaDto>>> GetMesas()
        {
            var mesas = await _context.Mesas.OrderBy(m => m.Numero).ToListAsync();

            // Las mesas creadas antes de existir el código lo reciben la primera vez que el admin las ve.
            if (EsAdmin && mesas.Any(m => string.IsNullOrEmpty(m.CodigoQR)))
            {
                foreach (var m in mesas.Where(m => string.IsNullOrEmpty(m.CodigoQR)))
                    m.CodigoQR = NuevoCodigo();
                await _context.SaveChangesAsync();
            }

            var dtos = mesas.Select(ADto).ToList();

            // Quien atiende el salón ve el código para sumar a otro comensal al seguimiento de la mesa.
            if (User?.IsInRole(nameof(RolUsuario.Administrador)) == true || User?.IsInRole(nameof(RolUsuario.Caja)) == true
                || User?.IsInRole(nameof(RolUsuario.Mesero)) == true)
            {
                var pines = await _context.Ocupaciones.Where(o => o.Abierta == true)
                    .ToDictionaryAsync(o => o.MesaId, o => o.Pin);
                foreach (var d in dtos) d.PinSeguimiento = pines.GetValueOrDefault(d.Id);
            }
            return dtos;
        }

        [HttpGet("operacion")]
        [Authorize(Roles = "Administrador,Mesero,Caja")]
        public async Task<ActionResult<List<MesaOperativa>>> Operacion()
        {
            var mesas = await _context.Mesas.AsNoTracking().OrderBy(m => m.Numero).ToListAsync();
            var visitas = await _context.Ocupaciones.AsNoTracking().Where(o => o.Abierta == true).ToDictionaryAsync(o => o.MesaId);
            var pedidos = await _context.Pedidos.AsNoTracking().Include(p => p.Detalles).ThenInclude(d => d.Platillo)
                .Where(p => p.Estado != EstadoPedido.Cancelado && p.Estado != EstadoPedido.Pagado).ToListAsync();
            var porMesa = pedidos.ToLookup(p => p.MesaId);
            return mesas.Select(m => new MesaOperativa(m.Id, m.Numero, m.Estado.ToString(), visitas.GetValueOrDefault(m.Id)?.Id,
                porMesa[m.Id].Select(p => new PedidoMesaOperativo(p.Id, p.Estado.ToString(), Cuentas.ConsumoPorCobrar(p))).ToList())).ToList();
        }

        [HttpPost("{id:int}/traslados")]
        [Authorize(Roles = "Administrador,Mesero")]
        public async Task<IActionResult> Trasladar(int id, TrasladarMesaDto dto)
        {
            var usuario = QproClaims.IdUsuario(HttpContext?.User);
            if (usuario == null) return Forbid();
            if (id == dto.DestinoId || dto.DestinoId <= 0 || dto.Clave == Guid.Empty)
                return BadRequest(new { message = "Elige una mesa distinta para el traslado." });

            await using var tx = await Ocupaciones.BloquearMesasAsync(_context, id, dto.DestinoId);
            var previo = await _context.TrasladosMesa.FirstOrDefaultAsync(t => t.Clave == dto.Clave && t.UsuarioId == usuario);
            if (previo != null)
            {
                if (previo.MesaOrigenId != id || previo.MesaDestinoId != dto.DestinoId || previo.OcupacionId != dto.OcupacionId)
                    return Conflict(new { message = "La clave de traslado ya se usó en otra operación." });
                return Ok(previo);
            }

            var origen = await _context.Mesas.FindAsync(id);
            var destino = await _context.Mesas.FindAsync(dto.DestinoId);
            if (origen == null || destino == null) return NotFound(new { message = "Una de las mesas ya no existe." });
            var visita = await Ocupaciones.AbiertaAsync(_context, id);
            if (visita == null || visita.Id != dto.OcupacionId)
                return Conflict(new { message = "La visita original se cerró o cambió de mesa." });

            var destinoOcupado = destino.Estado != EstadoMesa.Disponible ||
                await _context.Ocupaciones.AnyAsync(o => o.MesaId == destino.Id && o.Abierta == true) ||
                await _context.Pedidos.AnyAsync(p => p.MesaId == destino.Id && p.Estado != EstadoPedido.Pagado && p.Estado != EstadoPedido.Cancelado) ||
                await _context.SolicitudesCuenta.AnyAsync(s => s.MesaId == destino.Id && s.Estado == SolicitudCuenta.Pendiente) ||
                await _context.LlamadasMesero.AnyAsync(l => l.MesaId == destino.Id && l.Activa == true);
            if (destinoOcupado) return Conflict(new { message = "La mesa de destino ya no está libre." });

            var pedidos = await _context.Pedidos.Where(p => p.OcupacionId == visita.Id &&
                p.Estado != EstadoPedido.Cancelado && p.Estado != EstadoPedido.Pagado).ToListAsync();
            if (pedidos.Count == 0) return Conflict(new { message = "Esta visita ya no tiene pedidos activos." });
            var solicitudes = await _context.SolicitudesCuenta.Where(s => s.MesaId == id && s.Estado == SolicitudCuenta.Pendiente).ToListAsync();
            foreach (var solicitud in solicitudes) solicitud.MesaId = destino.Id;
            var llamadas = await _context.LlamadasMesero.Where(l => l.MesaId == id && l.Activa == true &&
                (l.OcupacionId == visita.Id || l.OcupacionId == null)).ToListAsync();
            foreach (var llamada in llamadas)
            {
                llamada.OcupacionId = visita.Id;
                llamada.MesaId = destino.Id;
            }

            foreach (var pedido in pedidos)
            {
                pedido.MesaOrigenEnvioId ??= id;
                pedido.MesaId = destino.Id;
            }
            visita.MesaId = destino.Id;
            destino.Estado = solicitudes.Count > 0 || origen.Estado == EstadoMesa.EsperandoPago
                ? EstadoMesa.EsperandoPago : EstadoMesa.Ocupada;
            origen.Estado = EstadoMesa.Disponible;

            var registro = new TrasladoMesa
            {
                Clave = dto.Clave, OcupacionId = visita.Id, MesaOrigenId = id, MesaDestinoId = destino.Id,
                Fecha = DateTime.UtcNow, UsuarioId = usuario.Value
            };
            _context.TrasladosMesa.Add(registro);
            await _context.SaveChangesAsync();
            await tx.CommitAsync();
            return Ok(registro);
        }

        /// <summary>Lo único que el comensal sabe de su mesa: el número, a partir del código de su QR.</summary>
        [HttpGet("qr/{codigo}")]
        [AllowAnonymous]
        [EnableRateLimiting("cliente-mesa")]
        public async Task<ActionResult<MesaPublicaDto>> GetMesaPorCodigo(string codigo)
        {
            var mesa = await _context.Mesas.FirstOrDefaultAsync(m => m.CodigoQR == codigo);
            if (mesa == null)
                return NotFound(new { message = "Este código QR ya no es válido. Pide al mesero el código de tu mesa." });
            return new MesaPublicaDto { Numero = mesa.Numero };
        }

        /// <summary>
        /// Cambia el código de todas las mesas (por ejemplo, si alguien se llevó la foto de un QR).
        /// Los QR impresos antes dejan de servir.
        /// </summary>
        [HttpPost("codigos")]
        [Authorize(Roles = "Administrador")]
        public async Task<ActionResult<IEnumerable<MesaDto>>> RegenerarCodigos()
        {
            var mesas = await _context.Mesas.OrderBy(m => m.Numero).ToListAsync();
            foreach (var m in mesas) m.CodigoQR = NuevoCodigo();
            await _context.SaveChangesAsync();
            return mesas.Select(ADto).ToList();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<MesaDto>> GetMesa(int id)
        {
            var mesa = await _context.Mesas.FindAsync(id);
            if (mesa == null) return NotFound();

            return new MesaDto
            {
                Id = mesa.Id,
                Numero = mesa.Numero,
                Estado = mesa.Estado.ToString()
            };
        }

        [HttpPost]
        [Authorize(Roles = "Administrador")]
        public async Task<ActionResult<Mesa>> PostMesa(Mesa mesa)
        {
            if (mesa.Numero <= 0)
                return BadRequest("El número de mesa debe ser mayor que cero");
            if (await _context.Mesas.AnyAsync(m => m.Numero == mesa.Numero))
                return Conflict(new { message = $"Ya existe la mesa {mesa.Numero}" });

            mesa.Id = 0;
            mesa.CodigoQR = NuevoCodigo();
            _context.Mesas.Add(mesa);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetMesa), new { id = mesa.Id }, mesa);
        }

        /// <summary>Actualiza número y/o estado; los campos vacíos se conservan.</summary>
        [HttpPut("{id}")]
        [Authorize(Roles = "Administrador")]
        public async Task<IActionResult> PutMesa(int id, MesaDto dto)
        {
            if (id != dto.Id) return BadRequest();

            // Mismo candado que PUT {id}/estado: liberar no debe cruzarse con un pedido nuevo de la mesa.
            await using var tx = await Ocupaciones.BloquearMesaAsync(_context, id);
            var mesa = await _context.Mesas.FindAsync(id);
            if (mesa == null) return NotFound();

            if (dto.Numero > 0) mesa.Numero = dto.Numero;
            if (!string.IsNullOrWhiteSpace(dto.Estado))
            {
                if (!Enum.TryParse<EstadoMesa>(dto.Estado, true, out var estado) || !Enum.IsDefined(estado))
                    return BadRequest($"Estado inválido: {dto.Estado}");
                var rechazo = await CambiarEstadoAsync(mesa, estado);
                if (rechazo != null) return rechazo;
            }

            await _context.SaveChangesAsync();
            await tx.CommitAsync();
            return NoContent();
        }

        [HttpPut("{id}/estado")]
        [Authorize(Roles = "Administrador,Caja,Mesero")]
        public async Task<IActionResult> ActualizarEstado(int id, [FromBody] ActualizarEstadoMesaDto dto)
        {
            await using var tx = await Ocupaciones.BloquearMesaAsync(_context, id);
            var mesa = await _context.Mesas.FindAsync(id);

            if (mesa == null)
                return NotFound($"Mesa con ID {id} no encontrada");

            // Validar que el estado sea válido
            if (!Enum.TryParse<EstadoMesa>(dto.Estado, true, out var estadoEnum) || !Enum.IsDefined(estadoEnum))
            {
                return BadRequest($"Estado inválido: {dto.Estado}. Estados válidos: Disponible, Ocupada, EsperandoPago");
            }

            var rechazo = await CambiarEstadoAsync(mesa, estadoEnum);
            if (rechazo != null) return rechazo;
            await _context.SaveChangesAsync();
            await tx.CommitAsync();

            return Ok(new MesaDto
            {
                Id = mesa.Id,
                Numero = mesa.Numero,
                Estado = mesa.Estado.ToString()
            });
        }

        /// <summary>
        /// Una mesa con consumo abierto no se libera cambiándole el estado: primero se cobra o se
        /// cancela lo pendiente. Devuelve el rechazo (409 con el motivo) o null si el cambio se aplicó.
        /// </summary>
        private async Task<IActionResult?> CambiarEstadoAsync(Mesa mesa, EstadoMesa estado)
        {
            if (estado == EstadoMesa.Disponible)
            {
                var abiertos = await Cuentas.AbiertosDeMesaAsync(_context, mesa.Id);
                if (abiertos.Count > 0)
                {
                    var debe = abiertos.Sum(Cuentas.ConsumoPorCobrar);
                    return Conflict(new
                    {
                        message = $"La mesa {mesa.Numero} tiene {abiertos.Count} pedido(s) abierto(s) por {Cuentas.Pesos(debe)} pesos. Cóbralos o cancélalos antes de liberarla."
                    });
                }
                // Liberar es cerrar la visita: el seguimiento del comensal y sus llamadas terminan aquí.
                await Ocupaciones.CerrarAsync(_context, mesa);
                return null;
            }
            mesa.Estado = estado;
            return null;
        }

        public const int MaximoMesas = 200;

        /// <summary>
        /// Deja el salón con las mesas 1..N: crea las que faltan y retira las de número mayor.
        /// No retira una mesa ocupada o con pedidos en el historial (los pedidos guardan su mesa).
        /// </summary>
        [HttpPut("cantidad")]
        [Authorize(Roles = "Administrador")]
        public async Task<ActionResult<IEnumerable<MesaDto>>> FijarCantidad([FromBody] CantidadMesasDto dto)
        {
            if (dto.Cantidad < 1 || dto.Cantidad > MaximoMesas)
                return BadRequest(new { message = $"El número de mesas debe estar entre 1 y {MaximoMesas}" });

            var mesas = await _context.Mesas.ToListAsync();
            var sobrantes = mesas.Where(m => m.Numero > dto.Cantidad).ToList();
            var idsSobrantes = sobrantes.Select(m => m.Id).ToList();
            var conPedidos = await _context.Pedidos
                .Where(p => idsSobrantes.Contains(p.MesaId))
                .Select(p => p.MesaId).Distinct().ToListAsync();

            var bloqueadas = sobrantes
                .Where(m => m.Estado != EstadoMesa.Disponible || conPedidos.Contains(m.Id))
                .Select(m => m.Numero).OrderBy(n => n).ToList();
            if (bloqueadas.Count > 0)
            {
                return Conflict(new
                {
                    message = $"No se pueden retirar las mesas {string.Join(", ", bloqueadas)}: están ocupadas o tienen pedidos registrados.",
                    mesas = bloqueadas
                });
            }

            _context.Mesas.RemoveRange(sobrantes);
            var existentes = mesas.Select(m => m.Numero).ToHashSet();
            for (var n = 1; n <= dto.Cantidad; n++)
                if (!existentes.Contains(n))
                    _context.Mesas.Add(new Mesa { Numero = n, Estado = EstadoMesa.Disponible, CodigoQR = NuevoCodigo() });

            await _context.SaveChangesAsync();
            var resultado = await _context.Mesas.OrderBy(m => m.Numero).ToListAsync();
            foreach (var m in resultado.Where(m => string.IsNullOrEmpty(m.CodigoQR)))
                m.CodigoQR = NuevoCodigo();
            await _context.SaveChangesAsync();
            return resultado.Select(ADto).ToList();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Administrador")]
        public async Task<IActionResult> DeleteMesa(int id)
        {
            var mesa = await _context.Mesas.FindAsync(id);
            if (mesa == null) return NotFound();
            if (await _context.Pedidos.AnyAsync(p => p.MesaId == id))
                return Conflict(new { message = $"La mesa {mesa.Numero} tiene pedidos registrados y no se puede eliminar" });

            _context.Mesas.Remove(mesa);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}