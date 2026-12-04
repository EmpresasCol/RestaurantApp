using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RestaurantApi.Models;

namespace RestaurantApi.Controllers;

[ApiController]
[Route("api/domicilios/canales")]
[Authorize(Roles = "Administrador,Mesero,Caja")]
public class CanalesDomicilioController(RestauranteContext ctx) : ControllerBase
{
    public record DatosCanal(string Nombre, bool Externo, bool Activo, int Orden);

    [HttpGet]
    public Task<List<CanalDomicilio>> Listar() => ctx.CanalesDomicilio.AsNoTracking()
        .Where(c => c.Activo || User.IsInRole("Administrador"))
        .OrderBy(c => c.Orden).ThenBy(c => c.Nombre).ToListAsync();

    [HttpPost]
    [Authorize(Roles = "Administrador")]
    public Task<IActionResult> Crear(DatosCanal datos) => Guardar(null, datos);

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Administrador")]
    public Task<IActionResult> Actualizar(int id, DatosCanal datos) => Guardar(id, datos);

    private async Task<IActionResult> Guardar(int? id, DatosCanal datos)
    {
        var nombre = datos.Nombre?.Trim();
        if (string.IsNullOrWhiteSpace(nombre) || nombre.Length > 80)
            return BadRequest(new { message = "Indica un nombre de hasta 80 caracteres." });
        if (await ctx.CanalesDomicilio.AnyAsync(c => c.Id != id && c.Nombre.ToLower() == nombre.ToLower()))
            return Conflict(new { message = "Ese canal ya existe." });

        var canal = id.HasValue ? await ctx.CanalesDomicilio.FindAsync(id.Value) : new CanalDomicilio();
        if (canal == null) return NotFound();
        canal.Nombre = nombre;
        canal.Externo = datos.Externo;
        canal.Activo = datos.Activo;
        canal.Orden = datos.Orden;
        if (!id.HasValue) ctx.CanalesDomicilio.Add(canal);
        await ctx.SaveChangesAsync();
        return Ok(canal);
    }
}
