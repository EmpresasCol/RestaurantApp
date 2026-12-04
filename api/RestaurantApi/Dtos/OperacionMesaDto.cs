namespace RestaurantApi.Dtos;

public record TrasladarMesaDto(int DestinoId, int OcupacionId, Guid Clave);
public record PedidoMesaOperativo(int Id, string Estado, decimal Pendiente);
public record MesaOperativa(int Id, int Numero, string Estado, int? OcupacionId, List<PedidoMesaOperativo> Pedidos);
