using System.ComponentModel.DataAnnotations.Schema;

namespace RestaurantApi.Models
{
    public enum RolUsuario
    {
        Administrador,
        Mesero,
        Cocina,
        Caja,
        Domiciliario
        
    }

    public class Usuario
    {
        public int Id { get; set; }
        public string Nombre { get; set; } = null!;

        [Column("Usuario")]
        public string NombreUsuario { get; set; } = null!;

        public string ClaveHash { get; set; } = null!;
        public RolUsuario Rol { get; set; }
        [System.Text.Json.Serialization.JsonIgnore]
        public string? RolesAsignados { get; set; }
        [NotMapped]
        public RolUsuario[] Roles
        {
            get => RolesAsignados == null ? new[] { Rol } :
                RolesAsignados.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(Enum.Parse<RolUsuario>).Distinct().ToArray();
            set => RolesAsignados = value == null ? null : string.Join(",", value.Distinct());
        }
        public bool TieneRol(RolUsuario rol) => Roles.Contains(rol);
        public void NormalizarRoles()
        {
            // Conserva un rol principal para clientes anteriores; Mesero abre la app móvil.
            var roles = Roles;
            Rol = roles.Contains(RolUsuario.Administrador) ? RolUsuario.Administrador :
                roles.Contains(RolUsuario.Mesero) ? RolUsuario.Mesero : roles.First();
            Roles = roles.OrderBy(r => r).ToArray();
        }
        /// <summary>False = no puede iniciar sesión. Se usa en vez de borrar si tiene historial.</summary>
        public bool Activo { get; set; } = true;
    }
}