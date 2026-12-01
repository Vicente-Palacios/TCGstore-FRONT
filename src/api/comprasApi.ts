import { API_BASE_URL } from "../config";
import type { Compra, CompraCreada } from "../types";

// Igual que el resto del front: solo se habla con el API Gateway (nunca directo con la EC2).
async function request<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    // El BFF responde {"message": "..."} en los errores de negocio (p. ej. stock insuficiente)
    const text = await response.text().catch(() => "");
    let message = text;
    try {
      message = (JSON.parse(text) as { message?: string }).message ?? text;
    } catch {
      // no era JSON: se usa el texto tal cual
    }
    throw new Error(message || `Error ${response.status} ${response.statusText}`);
  }

  return (await response.json()) as T;
}

// El front solo envía qué cartas y cuántas. El precio y el comprador los decide el BFF
// (precios desde la BD, email desde el JWT). Responde 202: el pago se procesa después vía Kafka.
export function crearCompra(
  token: string,
  items: { cardId: string; quantity: number }[],
): Promise<CompraCreada> {
  return request<CompraCreada>("/api/compras", token, {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export function fetchMisCompras(token: string): Promise<Compra[]> {
  return request<Compra[]>("/api/compras/mias", token, { method: "GET" });
}
