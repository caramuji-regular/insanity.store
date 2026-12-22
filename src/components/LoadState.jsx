import { AlertTriangle, RotateCw } from 'lucide-react';

/** Mensagem de erro com botão para tentar de novo. */
export function ErrorState({ error, onRetry, compact = false }) {
  return (
    <div className={compact ? 'notice warn' : 'empty'} role="alert">
      <AlertTriangle size={compact ? 18 : 44} />
      {compact ? (
        <span>{error?.message || 'Não foi possível carregar.'}</span>
      ) : (
        <>
          <h3>Não foi possível carregar</h3>
          <p className="muted">{error?.message || 'Verifique sua conexão e tente de novo.'}</p>
        </>
      )}
      {onRetry && (
        <button className={compact ? 'link' : 'btn primary'} onClick={onRetry}>
          <RotateCw size={16} /> Tentar de novo
        </button>
      )}
    </div>
  );
}

/** Grade de cartões "fantasma" enquanto os produtos carregam. */
export function GridSkeleton({ count = 8 }) {
  return (
    <div className="product-grid" aria-busy="true" aria-label="Carregando produtos">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="pcard-skeleton" />
      ))}
    </div>
  );
}
