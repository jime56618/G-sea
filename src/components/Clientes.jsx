import { useRecordExport } from '../utils/useRecordExport';
import RecordExportTools, { RecordPageCheckbox, RecordRowCheckbox } from './RecordExportTools';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import TableRowActions from './TableRowActions';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiPlus,
  FiX,
  FiSearch,
  FiMail,
  FiPhone,
  FiChevronLeft,
  FiChevronRight,
  FiUsers,
  FiCheckCircle,
  FiAlertCircle,
} from 'react-icons/fi';
import './css/Clientes.css';
import { readModuleCache, writeModuleCache } from '../utils/moduleCache';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
const CACHE_KEY = 'clientes_list';

function authHeaders() {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function mapContratanteFromApi(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    rfc: row.rfc || '',
    correo: row.email || '',
    telefono: row.telefono || '',
    direccion: row.direccion || '',
    polizas_count: row.polizas_count ?? 0,
    fechaAlta: row.created_at?.slice(0, 10) || '',
    folioCliente: `CLI-${row.id}`,
    estatus: 'Activo',
  };
}

export default function Clientes() {
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const cached = useMemo(() => readModuleCache(CACHE_KEY), []);
  const [clients, setClients] = useState(() => (Array.isArray(cached) ? cached : []));
  const [loading, setLoading] = useState(!cached);
  const [listError, setListError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [polizasFilter, setPolizasFilter] = useState('todos');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  useEffect(() => {
    if (location.state?.dashboardCreate) {
      const remainingState = { ...location.state };
      delete remainingState.dashboardCreate;
      navigate(location.pathname + location.search + location.hash, { replace: true, state: remainingState });
    }
  }, [location, navigate]);
  const [modalState, setModalState] = useState(() => ({ type: location.state?.dashboardCreate && can('contratantes.manage') && can('contratantes.view') ? 'agregar' : null, data: null }));

  const loadContratantes = useCallback(async (signal) => {
    if (!cached) setLoading(true);
    setListError('');
    try {
      const res = await fetch(`${API_URL}/contratantes?per_page=100`, {
        headers: authHeaders(),
        ...(signal ? { signal } : {}),
      });
      const json = await res.json();
      if (!res.ok) {
        setListError(json.message || 'No se pudieron cargar los clientes');
        if (!cached) setClients([]);
        return;
      }
      const rows = (json.data || []).map(mapContratanteFromApi);
      setClients(rows);
      writeModuleCache(CACHE_KEY, rows);
    } catch (e) {
      if (e?.name === 'AbortError') return;
      setListError('Error de red al cargar clientes');
      if (!cached) setClients([]);
    } finally {
      setLoading(false);
    }
  }, [cached]);

  useEffect(() => {
    const controller = new AbortController();
    loadContratantes(controller.signal);
    return () => controller.abort();
  }, [loadContratantes]);

  const openModal = (type, data = null) => setModalState({ type, data });
  const closeModal = () => setModalState({ type: null, data: null });

  const clientesKpis = useMemo(() => {
    let conPolizas = 0;
    let sinPolizas = 0;
    let totalPolizas = 0;
    for (const c of clients) {
      const count = Number(c.polizas_count) || 0;
      totalPolizas += count;
      if (count > 0) conPolizas += 1;
      else sinPolizas += 1;
    }
    return {
      total: clients.length,
      conPolizas,
      sinPolizas,
      totalPolizas,
    };
  }, [clients]);

  const filteredClients = useMemo(() => {
    const t = searchTerm.toLowerCase();
    return clients.filter((c) => {
      const count = Number(c.polizas_count) || 0;
      if (polizasFilter === 'con_polizas' && count <= 0) return false;
      if (polizasFilter === 'sin_polizas' && count > 0) return false;
      if (!t) return true;
      return (
        c.nombre.toLowerCase().includes(t) ||
        (c.rfc && c.rfc.toLowerCase().includes(t)) ||
        (c.correo && c.correo.toLowerCase().includes(t)) ||
        (c.telefono && c.telefono.includes(t))
      );
    });
  }, [clients, searchTerm, polizasFilter]);

  const hasActiveFilters = Boolean(searchTerm.trim() || polizasFilter !== 'todos');

  const handleClearFilters = () => {
    setSearchTerm('');
    setPolizasFilter('todos');
    setCurrentPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / itemsPerPage));
  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  const currentItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredClients.slice(start, start + itemsPerPage);
  }, [filteredClients, currentPage, itemsPerPage]);

  const exportController = useRecordExport('clientes', { q: searchTerm }, currentItems.map(item => item.id), loading);

  return (
    <div className="clientes-container">
      <Sidebar onExpand={setIsSidebarExpanded} />
      <div
        className={`clientes-main-content ${
          isSidebarExpanded ? 'clientes-sidebar-expanded' : 'clientes-sidebar-collapsed'
        }`}
      >
        <Navbar />
        <main className="clientes-main">
          <div className="crm-mod-header">
            <div className="crm-mod-header-left">
              <h1 className="crm-mod-title">Cartera de Clientes</h1>
              <p className="crm-mod-subtitle">
                Consulta contratantes registrados, datos de contacto y pólizas asociadas.
              </p>
            </div>
            <div className="crm-mod-actions">
              <RecordExportTools controller={exportController} buttonClass="clientes-btn-documento" />
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="clientes-btn-agregar"
                onClick={() => openModal('agregar')}
              >
                <FiPlus /> <span>Nuevo Cliente</span>
              </motion.button>
            </div>
          </div>

          {listError && (
            <p className="gsea-auth-error" style={{ margin: '0 0 1rem' }}>
              {listError}
            </p>
          )}
          {loading && <p style={{ margin: '0 0 1rem' }}>Cargando…</p>}

          <section className="crm-kpi-grid crm-kpi-grid--3" aria-label="Indicadores de clientes">
            <button
              type="button"
              className={`crm-kpi-card ${!hasActiveFilters ? 'is-active' : ''}`}
              onClick={handleClearFilters}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Total de clientes</span>
                <span className="crm-kpi-value">{clientesKpis.total.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">{clientesKpis.totalPolizas.toLocaleString('es-MX')} pólizas asociadas</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--blue">
                <FiUsers size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${polizasFilter === 'con_polizas' ? 'is-active' : ''}`}
              onClick={() => {
                setPolizasFilter((prev) => (prev === 'con_polizas' ? 'todos' : 'con_polizas'));
                setCurrentPage(1);
              }}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Con pólizas</span>
                <span className="crm-kpi-value">{clientesKpis.conPolizas.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">Con al menos 1 póliza</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--green">
                <FiCheckCircle size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${polizasFilter === 'sin_polizas' ? 'is-active' : ''}`}
              onClick={() => {
                setPolizasFilter((prev) => (prev === 'sin_polizas' ? 'todos' : 'sin_polizas'));
                setCurrentPage(1);
              }}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Sin pólizas</span>
                <span className="crm-kpi-value">{clientesKpis.sinPolizas.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">Pendientes de emisión</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--amber">
                <FiAlertCircle size={20} />
              </span>
            </button>
          </section>

          <section className="crm-filters-card" aria-label="Buscador y filtros de clientes">
            <div className="crm-filters-top">
              <div className="crm-search-wrapper">
                <FiSearch className="crm-search-icon" size={18} />
                <input
                  type="text"
                  placeholder="Buscar por nombre, RFC, email o teléfono..."
                  className="crm-search-input"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>

              <button
                type="button"
                className="crm-btn-clear"
                onClick={handleClearFilters}
                disabled={!hasActiveFilters}
              >
                <FiX size={16} />
                Limpiar filtros
              </button>
            </div>

            <div className="crm-filters-grid crm-filters-grid--cols-2">
              <div className="crm-filter-field">
                <label htmlFor="clientes-filter-polizas">Pólizas asociadas</label>
                <select
                  id="clientes-filter-polizas"
                  className="crm-filter-control"
                  value={polizasFilter}
                  onChange={(e) => {
                    setPolizasFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="todos">Todos los clientes</option>
                  <option value="con_polizas">Con pólizas</option>
                  <option value="sin_polizas">Sin pólizas</option>
                </select>
              </div>
            </div>

            <div className="crm-filters-meta">
              <span>
                Mostrando <strong>{filteredClients.length.toLocaleString('es-MX')}</strong> de{' '}
                <strong>{clients.length.toLocaleString('es-MX')}</strong> clientes
              </span>
            </div>
          </section>
          <div className="clientes-table-container">
            <div className="clientes-table-responsive">
              <table className="clientes-table">
                <thead>
                  <tr>

                    <th style={{ position: 'relative' }}><RecordPageCheckbox controller={exportController} />Cliente</th>
                    <th>RFC</th>
                    <th>Email</th>
                    <th>Teléfono</th>
                    <th>Pólizas</th>
                    <th className="crm-actions-header">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {currentItems.map((client, index) => (
                    <motion.tr
                      key={client.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.04 }}
                      className="clientes-table-row"
                    >
                      <td style={{ position: "relative" }}>
                        <RecordRowCheckbox controller={exportController} id={client.id} />
                        <div className="clientes-client-cell">
                          <div className="clientes-client-info">
                            <span className="clientes-client-fullname">{client.nombre}</span>
                            <span className="clientes-client-folio">{client.folioCliente}</span>
                          </div>
                        </div>
                      </td>
                      <td className="clientes-rfc-cell">{client.rfc}</td>
                      <td className="clientes-email-cell">
                        <div className="clientes-email-wrapper">
                          <FiMail className="clientes-email-icon" />
                          <span>{client.correo}</span>
                        </div>
                      </td>
                      <td className="clientes-phone-cell">
                        <div className="clientes-phone-wrapper">
                          <FiPhone className="clientes-phone-icon" />
                          <span>{client.telefono}</span>
                        </div>
                      </td>
                      <td>{client.polizas_count}</td>
                      <td className="clientes-actions-cell crm-actions-cell">
                        <TableRowActions onEdit={() => openModal('editar', client)} />
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="clientes-pagination-wrapper">
              <div className="clientes-pagination-info">
                Mostrando <span className="clientes-pagination-highlight">{currentItems.length}</span> de{' '}
                <span className="clientes-pagination-highlight">{filteredClients.length}</span> registros
              </div>

              <div className="clientes-pagination-right">
                <label className="clientes-page-size">
                  <span>Registros por página</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => setItemsPerPage(Number(e.target.value))}
                  >
                    {[5, 10, 20, 50].map((size) => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </label>

                <div className="clientes-pagination-controls">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => p - 1)}
                    className="clientes-pagination-prev"
                    aria-label="Página anterior"
                  >
                    <FiChevronLeft />
                  </motion.button>

                  <label className="clientes-page-picker">
                    <span>Página</span>
                    <select
                      value={currentPage}
                      onChange={(e) => setCurrentPage(Number(e.target.value))}
                    >
                      {Array.from({ length: totalPages }, (_, index) => (
                        <option key={index + 1} value={index + 1}>
                          {index + 1}
                        </option>
                      ))}
                    </select>
                    <span>de {totalPages}</span>
                  </label>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => p + 1)}
                    className="clientes-pagination-next"
                    aria-label="Página siguiente"
                  >
                    <FiChevronRight />
                  </motion.button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      <AnimatePresence>
        {modalState.type && (
          <div className="clientes-modal-overlay clientes-drawer-overlay">
            {modalState.type === 'agregar' && (
              <FormularioCliente
                title="Nuevo Cliente"
                onClose={closeModal}
                onSaved={() => {
                  closeModal();
                  loadContratantes();
                }}
              />
            )}
            {modalState.type === 'editar' && modalState.data && (
              <FormularioCliente
                title="Editar Cliente"
                initial={modalState.data}
                onClose={closeModal}
                onSaved={() => {
                  closeModal();
                  loadContratantes();
                }}
              />
            )}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FormularioCliente({ title, onClose, onSaved, initial }) {
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [form, setForm] = useState(() => ({
    nombre: initial?.nombre || '',
    rfc: initial?.rfc || '',
    correo: initial?.correo || '',
    telefono: initial?.telefono || '',
    direccion: initial?.direccion || '',
  }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      const body = {
        nombre: form.nombre.trim(),
        rfc: form.rfc.trim() || null,
        email: form.correo.trim() || null,
        telefono: form.telefono.trim() || null,
        direccion: form.direccion.trim() || null,
      };

      const isEdit = Boolean(initial?.id);
      const url = isEdit ? `${API_URL}/contratantes/${initial.id}` : `${API_URL}/contratantes`;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.message ||
          (data.errors && Object.values(data.errors).flat().join(' ')) ||
          'Error al guardar';
        setErr(msg);
        return;
      }
      onSaved();
    } catch (ex) {
      setErr('Error de red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: 10 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="clientes-modal-panel clientes-modal-form-panel clientes-drawer-panel"
    >
      <div className="clientes-modal-header">
        <h2 className="clientes-modal-title">{title}</h2>
        <button type="button" onClick={onClose} className="clientes-modal-close-btn" aria-label="Cerrar">
          <FiX size={18} />
        </button>
      </div>

      <form className="clientes-modal-form-content" onSubmit={handleSubmit}>
        <div className="clientes-form-section crm-modal-scroll">
          {err && <p className="gsea-auth-error">{err}</p>}
          <section className="crm-modal-section">
            <h3 className="clientes-form-section-title">Datos del contratante</h3>

            <div className="clientes-form-grid">
              <div className="clientes-form-group">
                <label>Nombre o razón social <span className="crm-required">*</span></label>
                <input
                  type="text"
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  placeholder="Ej: Juan Pérez García"
                  required
                />
              </div>
              <div className="clientes-form-group">
                <label>RFC</label>
                <input
                  type="text"
                  value={form.rfc}
                  onChange={(e) => setForm({ ...form, rfc: e.target.value })}
                  placeholder="XXXX000101XXX"
                />
              </div>
              <div className="clientes-form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={form.correo}
                  onChange={(e) => setForm({ ...form, correo: e.target.value })}
                  placeholder="cliente@email.com"
                />
              </div>
              <div className="clientes-form-group">
                <label>Teléfono</label>
                <input
                  type="text"
                  value={form.telefono}
                  onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                  placeholder="999 000 0000"
                />
              </div>
              <div className="clientes-form-group clientes-full-width">
                <label>Dirección</label>
                <input
                  type="text"
                  value={form.direccion}
                  onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                  placeholder="Calle, número, colonia, ciudad"
                />
              </div>
            </div>
          </section>
        </div>

        <div className="clientes-form-actions">
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onClose}
            className="clientes-btn-cancel"
          >
            Cancelar
          </motion.button>
          <motion.button
            type="submit"
            disabled={saving}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="clientes-btn-save"
          >
            {saving ? 'Guardando…' : 'Guardar Cliente'}
          </motion.button>
        </div>
      </form>
    </motion.div>
  );
}
