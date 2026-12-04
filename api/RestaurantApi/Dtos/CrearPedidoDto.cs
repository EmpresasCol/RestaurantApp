namespace RestaurantApi.Dtos
{
    public class CrearPedidoDto
    {
        public int UsuarioId { get; set; }
        public int MesaId { get; set; }
        /// <summary>Código secreto del QR. Obligatorio en el pedido anónimo del comensal; ahí MesaId se ignora.</summary>
        public string? CodigoMesa { get; set; }
        public Guid? ClaveEnvioQr { get; set; }
        public string? LlaveVisita { get; set; }
        public bool DesdeWebPersonal { get; set; }
        public int? OcupacionEsperadaId { get; set; }
        public List<CrearDetalleDto> Detalles { get; set; } = new();
    }

    public class CrearDetalleDto
    {
        public int? DetalleId { get; set; }
        public int PlatilloId { get; set; }
        public int Cantidad { get; set; }
        public string? Nota { get; set; }
        public decimal? PrecioEsperado { get; set; }
        public List<int>? Adiciones { get; set; }
        public List<int>? Incluidas { get; set; }
    }
}