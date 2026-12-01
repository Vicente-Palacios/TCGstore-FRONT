// Coincide con CardResponseDto del backend (cards/dto/CardResponseDto.java)
export interface Card {
  id: string;
  name: string;
  game: string;
  setName: string;
  rarity: string;
  condition: string;
  price: number;
  stock: number;
  imageUrl?: string;
}

// Coincide con CardRequestDto del backend (cards/dto/CardRequestDto.java)
export type CardInput = Omit<Card, "id">;

// Sugerencias para los formularios; el backend acepta cualquier texto,
// así que no son un enum estricto, solo opciones cómodas para el usuario.
export const GAMES = [
  "Pokémon",
  "Magic: The Gathering",
  "Yu-Gi-Oh!",
  "Digimon",
  "One Piece Card Game",
  "Otro",
] as const;

export const RARITIES = [
  "Común",
  "Infrecuente",
  "Rara",
  "Ultra Rara",
  "Secreta",
] as const;

export const CONDITIONS = [
  "Mint",
  "Near Mint",
  "Excelente",
  "Jugada",
  "Dañada",
] as const;

// --- Compras (Evaluación 3). Coincide con CompraResponseDto del backend (module/compras/dto) ---
export type EstadoCompra = "PENDIENTE" | "COMPLETADA" | "RECHAZADA" | "ERROR";

export interface CompraItem {
  cardId: string;
  cardName: string;
  quantity: number;
  unitPrice: number;
}

export interface Compra {
  id: string;
  status: EstadoCompra;
  paymentStatus: string; // consumer pago-cobro: PENDIENTE | APROBADO | RECHAZADO | ANULADO | REEMBOLSADO
  stockStatus: string; // consumer pago-inventario: PENDIENTE | DESCONTADO | SIN_STOCK | NO_APLICA | DEVUELTO
  total: number;
  createdAt: string;
  updatedAt: string;
  items: CompraItem[];
}

// Respuesta 202 de POST /api/compras
export interface CompraCreada {
  compraId: string;
  status: EstadoCompra;
  total: number;
}
