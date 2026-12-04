namespace RestaurantApi.Models;

public class CanalDomicilio
{
    public int Id { get; set; }
    public string Nombre { get; set; } = "";
    public bool Externo { get; set; }
    public bool Activo { get; set; } = true;
    public int Orden { get; set; }
}
