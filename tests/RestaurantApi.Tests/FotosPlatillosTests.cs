using Microsoft.AspNetCore.Mvc;
using RestaurantApi.Controllers;
using RestaurantApi.Models;
using RestaurantApi.Services;
using Xunit;

namespace RestaurantApi.Tests;

/// <summary>Fotos de la carta en disco: la carta pública devuelve rutas cortas, no data URI de cientos de KB.</summary>
public class FotosPlatillosTests : IDisposable
{
    private readonly string _carpeta = Path.Combine(Path.GetTempPath(), "qpro-fotos-" + Guid.NewGuid().ToString("N"));
    private static readonly string Jpeg = "data:image/jpeg;base64," + Convert.ToBase64String(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 }.Concat(new byte[64]).ToArray());

    public void Dispose()
    {
        if (Directory.Exists(_carpeta)) Directory.Delete(_carpeta, recursive: true);
    }

    private PlatillosController Controlador(RestaurantApi.RestauranteContext ctx, FotosPlatillos fotos)
        => new(ctx, TestDb.Inventario(ctx), fotos: fotos);

    private string Archivo(string? ruta) => Path.Combine(_carpeta, Path.GetFileName(ruta!));

    [Fact]
    public async Task Crear_con_foto_la_guarda_en_disco_y_la_carta_devuelve_la_ruta()
    {
        using var ctx = TestDb.Crear();
        var c = Controlador(ctx, new FotosPlatillos(_carpeta));

        var creado = await c.PostPlatillo(new Platillo { Nombre = "Arepa", Precio = 5000, ImagenUrl = Jpeg });
        var platillo = (Platillo)((CreatedAtActionResult)creado.Result!).Value!;

        Assert.True(FotosPlatillos.EsPropia(platillo.ImagenUrl));
        Assert.Equal(Convert.FromBase64String(Jpeg[(Jpeg.IndexOf(',') + 1)..]), File.ReadAllBytes(Archivo(platillo.ImagenUrl)));
        var carta = (await c.GetPlatillos()).Value!;
        Assert.Contains(carta, p => p.ImagenUrl == platillo.ImagenUrl);
    }

    [Fact]
    public async Task Cambiar_la_foto_borra_el_archivo_anterior_y_guardar_sin_cambios_lo_conserva()
    {
        using var ctx = TestDb.Crear();
        var c = Controlador(ctx, new FotosPlatillos(_carpeta));
        var platillo = (Platillo)((CreatedAtActionResult)(await c.PostPlatillo(new Platillo { Nombre = "Arepa", Precio = 5000, ImagenUrl = Jpeg })).Result!).Value!;
        var primera = platillo.ImagenUrl;

        Assert.IsType<NoContentResult>(await c.PutPlatillo(platillo.Id, new Platillo { Id = platillo.Id, Nombre = "Arepa", Precio = 6000, ImagenUrl = primera }));
        Assert.True(File.Exists(Archivo(primera)));

        Assert.IsType<NoContentResult>(await c.PutPlatillo(platillo.Id, new Platillo { Id = platillo.Id, Nombre = "Arepa", Precio = 6000, ImagenUrl = Jpeg }));
        var segunda = ctx.Platillos.Single(p => p.Id == platillo.Id).ImagenUrl;
        Assert.NotEqual(primera, segunda);
        Assert.False(File.Exists(Archivo(primera)));
        Assert.True(File.Exists(Archivo(segunda)));
    }

    [Theory]
    [InlineData("javascript:alert(1)")]
    [InlineData("/api/imagenes/../../etc/passwd")]
    [InlineData("data:image/svg+xml;base64,PHN2Zz4=")]
    public async Task Rechaza_fotos_que_no_son_imagen_ni_url_https(string foto)
    {
        using var ctx = TestDb.Crear();
        var c = Controlador(ctx, new FotosPlatillos(_carpeta));

        var r = await c.PostPlatillo(new Platillo { Nombre = "Arepa", Precio = 5000, ImagenUrl = foto });

        Assert.IsType<BadRequestObjectResult>(r.Result);
    }

    [Fact]
    public async Task Las_fotos_viejas_en_la_base_pasan_a_disco()
    {
        using var ctx = TestDb.Crear();
        ctx.Platillos.Add(new Platillo { Nombre = "Viejo", Precio = 1000, ImagenUrl = Jpeg, Activo = true });
        ctx.Platillos.Add(new Platillo { Nombre = "Con URL", Precio = 1000, ImagenUrl = "https://ejemplo.com/a.jpg", Activo = true });
        ctx.SaveChanges();

        Assert.Equal(1, await new FotosPlatillos(_carpeta).MoverDesdeLaBaseAsync(ctx));

        Assert.True(FotosPlatillos.EsPropia(ctx.Platillos.Single(p => p.Nombre == "Viejo").ImagenUrl));
        Assert.Equal("https://ejemplo.com/a.jpg", ctx.Platillos.Single(p => p.Nombre == "Con URL").ImagenUrl);
    }

    [Fact]
    public async Task Sin_carpeta_sigue_guardando_el_data_uri_en_la_base()
    {
        using var ctx = TestDb.Crear();
        var c = Controlador(ctx, new FotosPlatillos(null));

        var platillo = (Platillo)((CreatedAtActionResult)(await c.PostPlatillo(new Platillo { Nombre = "Arepa", Precio = 5000, ImagenUrl = Jpeg })).Result!).Value!;

        Assert.Equal(Jpeg, platillo.ImagenUrl);
    }
}
