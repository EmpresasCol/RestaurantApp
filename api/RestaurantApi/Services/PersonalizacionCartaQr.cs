using RestaurantApi.Dtos;
using RestaurantApi.Models;

namespace RestaurantApi.Services;

internal static class PersonalizacionCartaQr
{
    private const string Chicha = "Mr. Chicha";
    private const string Frecinea = "Frecinea";
    private static string? MarcaAdicion(string nombre) =>
        nombre.EndsWith($" · {Chicha}", StringComparison.Ordinal) ? Chicha :
        nombre.EndsWith($" · {Frecinea}", StringComparison.Ordinal) ? Frecinea : null;

    private static bool EsSalsa(Platillo opcion) => opcion.Categoria == "Salsas" &&
        !opcion.Nombre.StartsWith("Chantilly", StringComparison.Ordinal) &&
        !opcion.Nombre.StartsWith("Adición de durazno", StringComparison.Ordinal);

    private static bool EsTopping(Platillo opcion) =>
        !EsSalsa(opcion) && !opcion.Nombre.StartsWith("Adición de helado", StringComparison.Ordinal);

    public static string? Validar(CrearDetalleDto entrada, Platillo plato,
        IReadOnlyDictionary<int, Platillo> catalogo, out AdicionPedido[] opciones)
    {
        opciones = [];
        var pagas = entrada.Adiciones ?? [];
        var incluidas = entrada.Incluidas ?? [];
        if (MarcaAdicion(plato.Nombre) != null)
            return "Elige las adiciones dentro del producto que quieres personalizar.";

        var marca = plato.Categoria is "Tamaños" or Chicha ? Chicha :
            plato.Categoria is "Fresas" or "Las especiales" or "La Frecinea" or "La de compartir" or "Obleas" ? Frecinea : null;
        var comparte = plato.Categoria == "La de compartir" && plato.Nombre.StartsWith("La de compartir · ", StringComparison.Ordinal);
        var oblea = plato.Categoria == "Obleas" && plato.Nombre.StartsWith("Tradicional + 1 salsa", StringComparison.Ordinal);
        var especial = plato.Categoria == "La Frecinea" && plato.Nombre == "La Frecinea";
        var salsas = comparte || oblea || especial ? 1 : 0;
        var toppings = comparte ? 2 :
            oblea && plato.Nombre.Contains("topping", StringComparison.Ordinal) ? 1 : 0;

        if (incluidas.Count != salsas + toppings ||
            pagas.Distinct().Count() != pagas.Count || incluidas.Distinct().Count() != incluidas.Count)
            return "Revisa las elecciones incluidas y selecciona cada adición una sola vez.";

        var elegidas = pagas.Concat(incluidas).ToArray();
        if (elegidas.Any(id => marca == null || id == plato.Id || !catalogo.TryGetValue(id, out var opcion)
            || !opcion.Activo || MarcaAdicion(opcion.Nombre) != marca))
            return "Una adición ya no está disponible para este producto. Revisa tu selección.";

        if (incluidas.Count(id => EsSalsa(catalogo[id])) != salsas ||
            incluidas.Count(id => EsTopping(catalogo[id])) != toppings)
            return "Selecciona las salsas y los toppings incluidos que indica la carta.";

        opciones = incluidas.Order().Select(id => Crear(catalogo[id], marca!, true))
            .Concat(pagas.Order().Select(id => Crear(catalogo[id], marca!, false))).ToArray();
        return null;
    }

    private static AdicionPedido Crear(Platillo opcion, string marca, bool incluida) =>
        new(opcion.Id, opcion.Nombre[..^(marca.Length + 3)], incluida ? 0 : opcion.Precio, incluida);

}
