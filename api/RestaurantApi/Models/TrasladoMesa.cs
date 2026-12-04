namespace RestaurantApi.Models;

public class TrasladoMesa
{
    public int Id { get; set; }
    public Guid Clave { get; set; }
    public int OcupacionId { get; set; }
    public int MesaOrigenId { get; set; }
    public int MesaDestinoId { get; set; }
    public int UsuarioId { get; set; }
    public DateTime Fecha { get; set; }
}
