import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "react-oidc-context";
import { Link, useLocation } from "react-router-dom";
import { fetchMisCompras } from "../api/comprasApi";
import { useCards } from "../context/CardsContext";
import type { Compra } from "../types";
import { colors, fonts, radius, shadow } from "../theme";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("es-CL", {
  dateStyle: "medium",
  timeStyle: "short",
});

// Mientras haya compras PENDIENTES se consulta de nuevo cada 3 s (hasta 1 minuto):
// así se ve en vivo cómo los consumers de Kafka completan el cobro y el inventario.
const POLL_MS = 3000;
const POLL_MAX_MS = 60000;

const STATUS_LABEL: Record<string, string> = {
  PENDIENTE: "Procesando",
  COMPLETADA: "Completada",
  RECHAZADA: "Rechazada",
  ERROR: "Error",
};

const PART_LABEL: Record<string, string> = {
  PENDIENTE: "pendiente",
  APROBADO: "aprobado",
  RECHAZADO: "rechazado",
  ANULADO: "anulado (no se cobró)",
  REEMBOLSADO: "reembolsado",
  DESCONTADO: "descontado",
  SIN_STOCK: "sin stock",
  NO_APLICA: "no aplica",
  DEVUELTO: "devuelto",
};

export default function MyOrdersPage() {
  const auth = useAuth();
  const token = auth.user?.id_token;
  const location = useLocation();
  const nuevaCompraId = (location.state as { nuevaCompraId?: string } | null)?.nuevaCompraId;
  const { refetch: refetchCards } = useCards();

  const [compras, setCompras] = useState<Compra[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pollStart = useRef(0);
  const hadPending = useRef(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const data = await fetchMisCompras(token);
      setCompras(data);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    pollStart.current = Date.now();
    load();
  }, [load]);

  const hasPending = compras.some((c) => c.status === "PENDIENTE");

  useEffect(() => {
    if (hasPending) {
      hadPending.current = true;
      if (Date.now() - pollStart.current > POLL_MAX_MS) return;
      const id = setTimeout(load, POLL_MS);
      return () => clearTimeout(id);
    }
    // Cuando termina el procesamiento, el stock cambió: se recarga el catálogo.
    if (hadPending.current) {
      hadPending.current = false;
      refetchCards();
    }
  }, [hasPending, compras, load, refetchCards]);

  return (
    <div>
      <div style={styles.headerRow}>
        <div>
          <h1 style={styles.title}>Mis compras</h1>
          <p style={styles.subtitle}>
            Cada compra se procesa en dos partes: el cobro y el descuento de inventario.
            {compras.length > 0 && ` · ${compras.length} compra${compras.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <button style={styles.refreshButton} onClick={load}>
          Actualizar
        </button>
      </div>

      {nuevaCompraId && (
        <div style={styles.successBanner}>
          ¡Compra enviada! N.º {nuevaCompraId.slice(0, 8)} · el estado se actualiza solo en unos segundos.
        </div>
      )}
      {error && <div style={styles.errorBanner}>{error}</div>}

      {loading ? (
        <p style={styles.subtitle}>Cargando compras…</p>
      ) : compras.length === 0 ? (
        <div style={styles.emptyState}>
          <p style={styles.emptyTitle}>Aún no tienes compras</p>
          <p style={styles.emptyBody}>
            Agrega cartas desde el <Link to="/catalogo" style={styles.link}>catálogo</Link> y confirma tu carrito.
          </p>
        </div>
      ) : (
        <div style={styles.list}>
          {compras.map((compra) => (
            <article
              key={compra.id}
              style={{
                ...styles.order,
                ...(compra.id === nuevaCompraId ? styles.orderHighlight : {}),
              }}
            >
              <header style={styles.orderHeader}>
                <div>
                  <span style={styles.orderId}>Compra N.º {compra.id.slice(0, 8)}</span>
                  <span style={styles.orderDate}>
                    {dateFormatter.format(new Date(compra.createdAt))}
                  </span>
                </div>
                <span style={{ ...styles.badge, ...badgeColor(compra.status) }}>
                  {STATUS_LABEL[compra.status] ?? compra.status}
                </span>
              </header>

              <ul style={styles.items}>
                {compra.items.map((item) => (
                  <li key={item.cardId} style={styles.item}>
                    <span>
                      {item.quantity} × {item.cardName}
                    </span>
                    <span style={styles.itemPrice}>
                      {currencyFormatter.format(item.unitPrice * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              <footer style={styles.orderFooter}>
                <div style={styles.parts}>
                  <span style={styles.part}>
                    💳 Pago: <strong>{PART_LABEL[compra.paymentStatus] ?? compra.paymentStatus}</strong>
                  </span>
                  <span style={styles.part}>
                    📦 Inventario: <strong>{PART_LABEL[compra.stockStatus] ?? compra.stockStatus}</strong>
                  </span>
                </div>
                <span style={styles.total}>{currencyFormatter.format(compra.total)}</span>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function badgeColor(status: string): React.CSSProperties {
  switch (status) {
    case "COMPLETADA":
      return { background: "rgba(76, 140, 91, 0.16)", color: "#2F6B3E" };
    case "RECHAZADA":
    case "ERROR":
      return { background: colors.rubySoft, color: colors.ruby };
    default:
      return { background: colors.goldSoft, color: colors.goldStrong };
  }
}

const styles: Record<string, React.CSSProperties> = {
  headerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: "20px",
    flexWrap: "wrap",
    gap: "14px",
  },
  title: {
    fontFamily: fonts.display,
    fontSize: "28px",
    color: colors.onMat,
    margin: "0 0 4px",
    fontWeight: 600,
  },
  subtitle: {
    fontSize: "13px",
    color: colors.onMatMuted,
    margin: 0,
  },
  refreshButton: {
    padding: "10px 16px",
    borderRadius: radius.md,
    border: `1px solid ${colors.matLine}`,
    background: "transparent",
    color: colors.onMat,
    fontSize: "13px",
    cursor: "pointer",
  },
  successBanner: {
    fontSize: "13px",
    color: colors.onMat,
    background: colors.matDeep,
    border: `1px solid ${colors.gold}`,
    borderRadius: radius.md,
    padding: "12px 16px",
    marginBottom: "20px",
  },
  errorBanner: {
    fontSize: "13px",
    color: "#fff",
    background: colors.rubyStrong,
    borderRadius: radius.md,
    padding: "12px 16px",
    marginBottom: "20px",
  },
  emptyState: {
    padding: "48px 24px",
    textAlign: "center",
    border: `1px dashed ${colors.matLine}`,
    borderRadius: radius.lg,
    color: colors.onMatMuted,
  },
  emptyTitle: {
    fontFamily: fonts.display,
    fontSize: "18px",
    color: colors.onMat,
    margin: "0 0 6px",
  },
  emptyBody: {
    fontSize: "13px",
    margin: 0,
  },
  link: {
    color: colors.gold,
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
  order: {
    background: colors.card,
    borderRadius: radius.lg,
    boxShadow: shadow.tile,
    padding: "16px 20px",
    border: "2px solid transparent",
  },
  orderHighlight: {
    border: `2px solid ${colors.gold}`,
  },
  orderHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    marginBottom: "10px",
  },
  orderId: {
    display: "block",
    fontFamily: fonts.display,
    fontWeight: 600,
    fontSize: "16px",
    color: colors.ink,
  },
  orderDate: {
    fontSize: "12px",
    color: colors.inkMuted,
  },
  badge: {
    fontSize: "12px",
    fontWeight: 600,
    padding: "4px 12px",
    borderRadius: radius.pill,
    whiteSpace: "nowrap",
  },
  items: {
    listStyle: "none",
    margin: 0,
    padding: "8px 0",
    borderTop: `1px solid ${colors.cardBorder}`,
    borderBottom: `1px solid ${colors.cardBorder}`,
  },
  item: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: "13px",
    color: colors.ink,
    padding: "3px 0",
  },
  itemPrice: {
    color: colors.inkMuted,
  },
  orderFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    marginTop: "10px",
    flexWrap: "wrap",
  },
  parts: {
    display: "flex",
    gap: "16px",
    flexWrap: "wrap",
  },
  part: {
    fontSize: "12px",
    color: colors.inkMuted,
  },
  total: {
    fontFamily: fonts.display,
    fontWeight: 600,
    fontSize: "18px",
    color: colors.goldStrong,
  },
};
