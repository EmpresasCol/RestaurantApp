using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using RestaurantApi.Controllers;
using RestaurantApi.Dtos;
using RestaurantApi.Models;
using Xunit;

namespace RestaurantApi.Tests;

public class TrasladosMesaTests
{
    [Fact]
    public async Task Traslada_visita_y_reintentar_el_envio_QR_no_crea_otro_pedido()
    {
        using var ctx = TestDb.Crear();
        var pedidos = new PedidosController(ctx, NullLogger<PedidosController>.Instance, TestDb.Inventario(ctx));
        var solicitud = new CrearPedidoDto
        {
            CodigoMesa = TestDb.CodigoMesaUno,
            ClaveEnvioQr = Guid.NewGuid(),
            Detalles = { new() { PlatilloId = TestDb.PlatilloHamburguesaId, Cantidad = 2 } }
        };
        var creado = Assert.IsType<PedidoDto>(Assert.IsType<CreatedAtActionResult>((await pedidos.PostPedido(solicitud)).Result).Value);
        var visita = Assert.Single(ctx.Ocupaciones);
        var solicitudCuenta = new SolicitudCuenta { MesaId = 1, UsuarioId = TestDb.MeseroId, Estado = SolicitudCuenta.Pendiente };
        ctx.SolicitudesCuenta.Add(solicitudCuenta);
        await ctx.SaveChangesAsync();
        var mesas = TestDb.ComoMesero(new MesasController(ctx));
        var traslado = new TrasladarMesaDto(2, visita.Id, Guid.NewGuid());
        Assert.IsType<OkObjectResult>(await mesas.Trasladar(1, traslado));
        Assert.IsType<OkObjectResult>(await mesas.Trasladar(1, traslado));

        var repetido = Assert.IsType<PedidoDto>(Assert.IsType<OkObjectResult>((await pedidos.PostPedido(solicitud)).Result).Value);
        Assert.Equal(creado.Id, repetido.Id);
        Assert.Equal(2, repetido.MesaId);
        Assert.Equal(visita.Id, Assert.Single(ctx.Pedidos).OcupacionId);
        Assert.Equal(2, solicitudCuenta.MesaId);
        Assert.Single(ctx.TrasladosMesa);
        Assert.Equal(EstadoMesa.Disponible, ctx.Mesas.Find(1)!.Estado);
        Assert.Equal(EstadoMesa.EsperandoPago, ctx.Mesas.Find(2)!.Estado);

        solicitud.ClaveEnvioQr = Guid.NewGuid();
        solicitud.LlaveVisita = creado.Seguimiento;
        Assert.IsType<ConflictObjectResult>((await pedidos.PostPedido(solicitud)).Result);
        Assert.Single(ctx.Pedidos);
        Assert.Single(ctx.MovimientosInventario);
    }
}
