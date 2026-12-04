using System.Text.Json;

namespace RestaurantApi.Models;

public sealed record AdicionPedido(int PlatilloId, string Nombre, decimal Precio, bool Incluida)
{
    private static AdicionPedido[] Leer(PedidoDetalle detalle) =>
        detalle.AdicionesJson is string json ? JsonSerializer.Deserialize<AdicionPedido[]>(json) ?? [] : [];

    public static string? Describir(PedidoDetalle detalle)
    {
        if (detalle.AdicionesJson == null) return detalle.Nota;
        var partes = new List<string>();
        var opciones = Leer(detalle);
        var incluidas = opciones.Where(a => a.Incluida).Select(a => a.Nombre).ToArray();
        var extras = opciones.Where(a => !a.Incluida).Select(a => a.Nombre).ToArray();
        if (incluidas.Length > 0) partes.Add($"Incluye: {string.Join(", ", incluidas)}");
        if (extras.Length > 0) partes.Add($"Extras: {string.Join(", ", extras)}");
        if (!string.IsNullOrWhiteSpace(detalle.Nota)) partes.Add(detalle.Nota.Trim());
        return string.Join(" · ", partes);
    }

    public static IEnumerable<(int PlatilloId, int Cantidad)> ParaInventario(PedidoDetalle detalle)
    {
        yield return (detalle.PlatilloId, detalle.Cantidad);
        foreach (var opcion in Leer(detalle))
            yield return (opcion.PlatilloId, detalle.Cantidad);
    }
}
