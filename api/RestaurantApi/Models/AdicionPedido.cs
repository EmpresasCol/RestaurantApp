using System.Text.Json;

namespace RestaurantApi.Models;

public sealed record AdicionPedido(int PlatilloId, string Nombre, decimal Precio, bool Incluida)
{
    private static AdicionPedido[] Leer(string? valor) =>
        valor is string json ? JsonSerializer.Deserialize<AdicionPedido[]>(json) ?? [] : [];

    public static string? Describir(PedidoDetalle detalle) => Describir(detalle.AdicionesJson, detalle.Nota);
    public static string? Describir(DomicilioDetalle detalle) => Describir(detalle.AdicionesJson, detalle.Nota);

    private static string? Describir(string? opcionesJson, string? nota)
    {
        if (opcionesJson == null) return nota;
        var partes = new List<string>();
        var opciones = Leer(opcionesJson);
        var incluidas = opciones.Where(a => a.Incluida).Select(a => a.Nombre).ToArray();
        var extras = opciones.Where(a => !a.Incluida).Select(a => a.Nombre).ToArray();
        if (incluidas.Length > 0) partes.Add($"Incluye: {string.Join(", ", incluidas)}");
        if (extras.Length > 0) partes.Add($"Extras: {string.Join(", ", extras)}");
        if (!string.IsNullOrWhiteSpace(nota)) partes.Add(nota.Trim());
        return string.Join(" · ", partes);
    }

    public static IEnumerable<(int PlatilloId, int Cantidad)> ParaInventario(PedidoDetalle detalle) =>
        ParaInventario(detalle.PlatilloId, detalle.Cantidad, detalle.AdicionesJson);

    public static IEnumerable<(int PlatilloId, int Cantidad)> ParaInventario(DomicilioDetalle detalle) =>
        ParaInventario(detalle.PlatilloId, detalle.Cantidad, detalle.AdicionesJson);

    private static IEnumerable<(int PlatilloId, int Cantidad)> ParaInventario(int platilloId, int cantidad, string? opcionesJson)
    {
        yield return (platilloId, cantidad);
        foreach (var opcion in Leer(opcionesJson)) yield return (opcion.PlatilloId, cantidad);
    }
}
