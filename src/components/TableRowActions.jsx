import React from 'react';
import { FiEdit2, FiTrash2 } from 'react-icons/fi';

export default function TableRowActions({
  onEdit,
  onDelete,
  editTitle = 'Editar',
  deleteTitle = 'Eliminar',
}) {
  return (
    <div className="crm-table-actions">
      {onEdit && (
        <button
          type="button"
          className="crm-action-btn crm-action-btn--edit"
          onClick={onEdit}
          title={editTitle}
          aria-label={editTitle}
        >
          <FiEdit2 aria-hidden="true" />
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          className="crm-action-btn crm-action-btn--delete"
          onClick={onDelete}
          title={deleteTitle}
          aria-label={deleteTitle}
        >
          <FiTrash2 aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

