// api/RestaurantApi/Services/FotosPlatillos.cs
// Fotos de la carta como archivos en disco (Imagenes:Carpeta) y no como data URI en la base: la carta
// pública dejaba de descargar varios MB de JSON en cada visita y el navegador cachea cada foto un año
// (el nombre es único, así que una foto nueva nunca reutiliza la URL de la anterior).
// Sin Imagenes:Carpeta (por ejemplo en Render, cuyo disco se borra en cada despliegue) se sigue
// guardando el data URI en la base, como antes.

using Microsoft.EntityFrameworkCore;
using System.Text.RegularExpressions;

namespace RestaurantApi.Services
{
    public sealed partial class FotosPlatillos
    {
        public const string Ruta = "/api/imagenes";
        /// <summary>~2.2 MB de imagen. La web ya las reduce a 1000 px (~150 KB) antes de subirlas.</summary>
        public const int LargoMaximo = 3_000_000;

        private static readonly Dictionary<string, string> Extensiones = new(StringComparer.OrdinalIgnoreCase)
        {
            ["image/jpeg"] = ".jpg",
            ["image/jpg"] = ".jpg",
            ["image/png"] = ".png",
            ["image/webp"] = ".webp",
            ["image/heic"] = ".heic",
            ["image/heif"] = ".heic",
        };

        [GeneratedRegex(@"^/api/imagenes/[0-9a-f]{32}\.(jpg|png|webp|heic)$")]
        private static partial Regex RutaPropia();

        public string? Carpeta { get; }
        public bool Activa => Carpeta != null;

        public FotosPlatillos(string? carpeta)
        {
            if (string.IsNullOrWhiteSpace(carpeta)) return;
            Carpeta = Path.GetFullPath(carpeta);
            Directory.CreateDirectory(Carpeta);
        }

        public static bool EsPropia(string? url) => url != null && RutaPropia().IsMatch(url);

        /// <summary>Mensaje de error si la foto no es un data URI válido, una URL http(s) o una foto ya guardada; null si sirve.</summary>
        public static string? Validar(string? url)
        {
            if (string.IsNullOrEmpty(url) || EsPropia(url)) return null;
            if (url.StartsWith("data:", StringComparison.Ordinal))
                return ImagenDataUri.EsFoto(url, LargoMaximo) ? null : "La foto debe ser JPG, PNG o WebP de máximo 2 MB.";
            if (url.Length <= 2000 && Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme == Uri.UriSchemeHttps || u.Scheme == Uri.UriSchemeHttp))
                return null;
            return "La dirección de la foto debe empezar por https://";
        }

        /// <summary>Escribe el data URI como archivo y devuelve su ruta pública. Sin carpeta, o si no es data URI, lo devuelve igual.</summary>
        public async Task<string?> GuardarAsync(string? url)
        {
            if (Carpeta == null || url == null || !url.StartsWith("data:", StringComparison.Ordinal)) return url;

            var coma = url.IndexOf(',');
            var tipo = url[5..coma].Replace(";base64", "", StringComparison.OrdinalIgnoreCase);
            var nombre = Guid.NewGuid().ToString("N") + Extensiones[tipo];
            await File.WriteAllBytesAsync(Path.Combine(Carpeta, nombre), Convert.FromBase64String(url[(coma + 1)..]));
            return $"{Ruta}/{nombre}";
        }

        /// <summary>Borra el archivo de una foto propia que ya nadie usa. Un fallo solo deja un archivo huérfano.</summary>
        public void Borrar(string? url)
        {
            if (Carpeta == null || !EsPropia(url)) return;
            try { File.Delete(Path.Combine(Carpeta, Path.GetFileName(url!))); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        /// <summary>Pasa a archivos las fotos que siguen como data URI en la base. Devuelve cuántas movió.</summary>
        public async Task<int> MoverDesdeLaBaseAsync(RestauranteContext db)
        {
            if (Carpeta == null) return 0;
            var conFoto = await db.Platillos.Where(p => p.ImagenUrl != null && p.ImagenUrl.StartsWith("data:")).ToListAsync();
            var movidas = 0;
            foreach (var p in conFoto)
            {
                if (!ImagenDataUri.EsFoto(p.ImagenUrl, LargoMaximo)) continue;
                p.ImagenUrl = await GuardarAsync(p.ImagenUrl);
                movidas++;
            }
            if (movidas > 0) await db.SaveChangesAsync();
            return movidas;
        }
    }
}
