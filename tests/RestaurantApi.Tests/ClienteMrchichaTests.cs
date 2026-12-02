using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Mvc;
using RestaurantApi.Controllers;
using RestaurantApi.Dtos;
using RestaurantApi.Models;
using RestaurantApi.Services;
using Xunit;

namespace RestaurantApi.Tests;

public class ClienteMrchichaTests
{
    [Fact]
    public async Task Una_persona_con_tres_cargos_entra_en_web_y_app_con_los_mismos_permisos()
    {
        using var ctx = TestDb.Crear();
        var controller = TestDb.ComoAdmin(new UsuariosController(ctx));
        var persona = new Usuario { Nombre = "Grize", NombreUsuario = "grize", ClaveHash = "clave-prueba", Rol = RolUsuario.Mesero,
            Roles = new[] { RolUsuario.Mesero, RolUsuario.Cocina, RolUsuario.Caja } };
        Assert.IsType<CreatedAtActionResult>((await controller.PostUsuario(persona)).Result);
        var credenciales = new LoginRequestDto { Usuario = "grize", Clave = "clave-prueba" };
        foreach (var result in new[] { await controller.Login(credenciales), await controller.LoginMobile(credenciales) })
        {
            var login = Assert.IsType<LoginResponseDto>(Assert.IsType<OkObjectResult>(result.Result).Value);
            Assert.Equal(3, login.Roles.Length);
            var token = new JwtSecurityTokenHandler().ReadJwtToken(login.Token);
            Assert.Equal(new[] { "Caja", "Cocina", "Mesero" }, token.Claims.Where(c => c.Type == QproClaims.Rol).Select(c => c.Value).OrderBy(r => r));
            Assert.DoesNotContain("Administrador", login.Roles);
        }
    }

    [Fact]
    public async Task Rechaza_cargos_vacios_o_domiciliario()
    {
        using var ctx = TestDb.Crear();
        var controller = TestDb.ComoAdmin(new UsuariosController(ctx));
        foreach (var roles in new[] { Array.Empty<RolUsuario>(), new[] { RolUsuario.Domiciliario } })
        {
            var result = await controller.PostUsuario(new Usuario { Nombre = "Ana", NombreUsuario = "ana", ClaveHash = "clave-prueba", Roles = roles });
            Assert.IsType<BadRequestObjectResult>(result.Result);
        }
    }

    [Fact]
    public async Task Rechaza_tarjeta_en_un_cobro()
    {
        using var ctx = TestDb.Crear();
        TestDb.CrearPedidoDirecto(ctx, 1, 1, estado: EstadoPedido.Entregado);
        var result = await TestDb.ComoAdmin(new PagosController(ctx)).Cobrar(new CrearCobroDto { PedidoIds = { 1 }, MetodoPago = "Tarjeta" });
        Assert.IsType<BadRequestObjectResult>(result.Result);
        Assert.Empty(ctx.Pagos);
    }
}
