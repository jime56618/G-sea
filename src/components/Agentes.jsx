import { useRecordExport } from '../utils/useRecordExport';
import RecordExportTools, { RecordPageCheckbox, RecordRowCheckbox } from './RecordExportTools';
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
} from '@tanstack/react-table';
import { Dialog } from '@headlessui/react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, UserPlus,
  ChevronLeft, ChevronRight, X, AlertTriangle, Mail,
  Phone, MapPin, Building, User, Users, CheckCircle2, XCircle,
  Filter, FilterX, ArrowUpDown
} from 'lucide-react';

import Sidebar from './Sidebar';
import Navbar from './Navbar';
import TableRowActions from './TableRowActions';
import './css/Agentes.css';
import { apiFetch, ApiError } from '../utils/apiClient';
import { getActiveWorkspaceId } from '../utils/workspaceStorage';
import { readModuleCache, writeModuleCache } from '../utils/moduleCache';

const AGENTES_CACHE_KEY = 'agentes_list';
const ASEG_CACHE_KEY = 'aseguradoras_list';

export default function SeccionAgentes() {
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const cachedAgentes = useMemo(() => readModuleCache(AGENTES_CACHE_KEY), []);
  const [data, setData] = useState(() => (Array.isArray(cachedAgentes) ? cachedAgentes : []));
  const [aseguradoras, setAseguradoras] = useState(
    () => readModuleCache(ASEG_CACHE_KEY) || []
  );
  const [loading, setLoading] = useState(!cachedAgentes);
  const [globalFilter, setGlobalFilter] = useState('');
  const [sorting, setSorting] = useState([]);
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [filtroEmpresa, setFiltroEmpresa] = useState('todos');
  const [ordenamiento, setOrdenamiento] = useState('reciente');

  const [agentToEdit, setAgentToEdit] = useState(null);
  const [agentToDelete, setAgentToDelete] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState('');
  const [formData, setFormData] = useState({
    cedula: '',
    nombre: '',
    apellido: '',
    email: '',
    telefono: '',
    ciudad: '',
    estado: '',
    direccion: '',
    curp: '',
    rfc: '',
    fecha_nacimiento: '',
    fecha_alta: '',
    status: 'activo',
    claves: [{ aseguradora_id: '', clave_agente: '' }],
  });

  const normalizeWorkspaceAgent = (item) => ({
    id: item.id,
    workspace_id: item.workspace_id,
    agente_id: item.agente_id,
    status: item.status || 'activo',
    nombreCompleto: `${item.agente?.nombre || ''} ${item.agente?.apellido || ''}`.trim(),
    nombre: item.agente?.nombre || '',
    apellido: item.agente?.apellido || '',
    cedula: item.agente?.cedula || '',
    email: item.agente?.email || '',
    telefono: item.agente?.telefono || '',
    ciudad: item.agente?.ciudad || '',
    estado: item.agente?.estado || '',
    direccion: item.agente?.direccion || '',
    curp: item.agente?.curp || '',
    rfc: item.agente?.rfc || '',
    fecha_nacimiento: item.agente?.fecha_nacimiento || '',
    fecha_alta: item.agente?.fecha_alta || '',
    claves_aseguradora: item.claves_aseguradora || [],
  });

  const resetForm = () => {
    setFormData({
      cedula: '',
      nombre: '',
      apellido: '',
      email: '',
      telefono: '',
      ciudad: '',
      estado: '',
      direccion: '',
      curp: '',
      rfc: '',
      fecha_nacimiento: '',
      fecha_alta: '',
      status: 'activo',
      claves: [{ aseguradora_id: '', clave_agente: '' }],
    });
  };

  const openAddModal = () => {
    setApiError('');
    resetForm();
    setIsAddModalOpen(true);
  };

  const openEditModal = (agent) => {
    setApiError('');
    setFormData({
      cedula: agent.cedula || '',
      nombre: agent.nombre || '',
      apellido: agent.apellido || '',
      email: agent.email || '',
      telefono: agent.telefono || '',
      ciudad: agent.ciudad || '',
      estado: agent.estado || '',
      direccion: agent.direccion || '',
      curp: agent.curp || '',
      rfc: agent.rfc || '',
      fecha_nacimiento: agent.fecha_nacimiento || '',
      fecha_alta: agent.fecha_alta || '',
      status: agent.status || 'activo',
      claves: (agent.claves_aseguradora || []).length
        ? agent.claves_aseguradora.map((c) => ({
            aseguradora_id: String(c.aseguradora_id || ''),
            clave_agente: c.clave_agente || '',
          }))
        : [{ aseguradora_id: '', clave_agente: '' }],
    });
    setAgentToEdit(agent);
  };

  const empresas = useMemo(() => {
    const unique = [
      ...new Set(
        data.flatMap((item) =>
          (item.claves_aseguradora || [])
            .map((clave) => clave.aseguradora?.nombre)
            .filter(Boolean)
        )
      ),
    ];
    return ['todos', ...unique];
  }, [data]);

  const fetchAgentes = useCallback(async () => {
    try {
      setApiError('');
      const workspaceId = getActiveWorkspaceId();
      if (!workspaceId) {
        setApiError('No se detectó workspace activo. Cierra sesión y vuelve a entrar.');
        setLoading(false);
        return;
      }
      if (!cachedAgentes) setLoading(true);
      const json = await apiFetch(
        `/agentes_workspace?workspace_id=${workspaceId}&per_page=100`
      );
      const rows = (json.data || []).map(normalizeWorkspaceAgent);
      setData(rows);
      writeModuleCache(AGENTES_CACHE_KEY, rows);
    } catch (error) {
      console.error('Error cargando agentes:', error);
      setApiError(
        error instanceof ApiError ? error.message : 'Error de conexión con el servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, [cachedAgentes]);

  const fetchAseguradoras = useCallback(async () => {
    try {
      if (aseguradoras.length) return;
      const json = await apiFetch('/aseguradoras?per_page=100');
      const rows = json.data || [];
      setAseguradoras(rows);
      writeModuleCache(ASEG_CACHE_KEY, rows);
    } catch (error) {
      console.error('Error cargando aseguradoras:', error);
    }
  }, [aseguradoras.length]);

  useEffect(() => {
    fetchAgentes();
  }, [fetchAgentes]);

  useEffect(() => {
    if (!isAddModalOpen && !agentToEdit) return;
    fetchAseguradoras();
  }, [isAddModalOpen, agentToEdit, fetchAseguradoras]);

  const datosFiltrados = useMemo(() => {
    let filtered = [...data];
    if (filtroEstado !== 'todos') {
      filtered = filtered.filter((item) => item.status === filtroEstado);
    }
    if (filtroEmpresa !== 'todos') {
      filtered = filtered.filter((item) =>
        (item.claves_aseguradora || []).some(
          (clave) => clave.aseguradora?.nombre === filtroEmpresa
        )
      );
    }
    switch (ordenamiento) {
      case 'reciente':
        filtered.sort((a, b) => b.id - a.id);
        break;
      case 'antiguo':
        filtered.sort((a, b) => a.id - b.id);
        break;
      case 'nombre':
        filtered.sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
        break;
      default:
        break;
    }
    return filtered;
  }, [data, filtroEstado, filtroEmpresa, ordenamiento]);

  const stats = useMemo(() => ({
    total: datosFiltrados.length,
    activos: datosFiltrados.filter((a) => a.status === 'activo').length,
    inactivos: datosFiltrados.filter((a) => a.status === 'inactivo').length,
  }), [datosFiltrados]);

  const columns = useMemo(() => [
    {
      accessorKey: 'nombreCompleto',
      header: 'Agente',
      cell: info => (
        <div className="agents-agent-cell">
          <button className="agents-agent-name">
            {/* Se sustituyó la imagen por el SVG solicitado */}
            <svg 
              stroke="currentColor" 
              fill="none" 
              strokeWidth="2" 
              viewBox="0 0 24 24" 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              className="agents-agent-avatar tramites-agent-icon" 
              height="1em" 
              width="1em" 
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            <div className="agents-agent-info">
              <p className="agents-agent-fullname">{info.getValue()}</p>
              <p className="agents-agent-email">{info.row.original.email}</p>
            </div>
          </button>
        </div>
      ),
    },
    { accessorKey: 'cedula', header: 'Cédula' },
    { 
      accessorKey: 'telefono', 
      header: 'Teléfono', 
      cell: info => <span className="agents-phone-text">{info.getValue()}</span> 
    },
    { 
      accessorKey: 'ciudad', 
      header: 'Ciudad', 
      cell: info => <span className="agents-city-text">{info.getValue()}</span> 
    },
    {
      accessorKey: 'estado',
      header: 'Estado',
      cell: info => <span className="agents-city-text">{info.getValue()}</span>,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: info => (
        <span className={`agents-status-badge ${info.getValue() === 'activo' ? 'agents-status-active' : 'agents-status-inactive'}`}>
          {info.getValue()}
        </span>
      ),
    },
    { accessorKey: 'fecha_nacimiento', header: 'Nacimiento' },
    { accessorKey: 'curp', header: 'CURP' },
    { accessorKey: 'rfc', header: 'RFC' },
    { accessorKey: 'direccion', header: 'Dirección' },
    { accessorKey: 'fecha_alta', header: 'Alta' },
    {
      id: 'claves',
      header: 'Claves',
      cell: info => (
        <div className="agents-city-text">
          {(info.row.original.claves_aseguradora || []).map((clave) => (
            <div key={clave.id || `${clave.aseguradora_id}-${clave.clave_agente}`}>
              {(clave.aseguradora?.nombre || 'Aseguradora')}: {clave.clave_agente}
            </div>
          ))}
        </div>
      ),
    },
    {
      id: 'actions',
      header: 'Acciones',
      enableSorting: false,
      cell: info => (
        <TableRowActions
          onEdit={() => openEditModal(info.row.original)}
          onDelete={() => setAgentToDelete(info.row.original)}
        />
      ),
    },
  ], []);

  const table = useReactTable({
    data: datosFiltrados,
    columns,
    state: { globalFilter, sorting },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    initialState: { pagination: { pageSize: 8 } },
  });

  const exportController = useRecordExport('agentes', { q: globalFilter, status: filtroEstado, empresa: filtroEmpresa }, table.getRowModel().rows.map(row => row.original.id), loading);

  return (
    <div className="agents-container">
      <Sidebar onExpand={setIsSidebarExpanded} /> 

      <div className={`agents-main-content ${isSidebarExpanded ? 'sidebar-expanded' : 'sidebar-collapsed'}`}>
        <Navbar /> 

        <main className="agents-main">
          {apiError && <p className="agents-empty-subtext">{apiError}</p>}
          {loading && <p className="agents-empty-subtext">Cargando agentes...</p>}
          <div className="crm-mod-header">
            <div className="crm-mod-header-left">
              <h1 className="crm-mod-title">Agentes</h1>
              <p className="crm-mod-subtitle">Gestiona los permisos, claves y perfiles de tu equipo.</p>
            </div>
            <div className="crm-mod-actions">
              <RecordExportTools controller={exportController} buttonClass="agents-clear-filters" />
              <button type="button" onClick={openAddModal} className="agents-add-button">
                <UserPlus size={18} />
                <span>Agregar</span>
              </button>
            </div>
          </div>

          {/* Tarjetas de estadísticas */}
          <section className="crm-kpi-grid crm-kpi-grid--3" aria-label="Indicadores de agentes">
            <button
              type="button"
              className={`crm-kpi-card ${
                filtroEstado === 'todos' && filtroEmpresa === 'todos' && ordenamiento === 'reciente' && globalFilter === ''
                  ? 'is-active'
                  : ''
              }`}
              onClick={() => {
                setFiltroEstado('todos');
                setFiltroEmpresa('todos');
                setOrdenamiento('reciente');
                setGlobalFilter('');
              }}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Total de agentes</span>
                <span className="crm-kpi-value">{stats.total.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">Total filtrado actual</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--blue">
                <Users size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${filtroEstado === 'activo' ? 'is-active' : ''}`}
              onClick={() => setFiltroEstado((prev) => (prev === 'activo' ? 'todos' : 'activo'))}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Agentes activos</span>
                <span className="crm-kpi-value">{stats.activos.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">Operativos en promotoría</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--green">
                <CheckCircle2 size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${filtroEstado === 'inactivo' ? 'is-active' : ''}`}
              onClick={() => setFiltroEstado((prev) => (prev === 'inactivo' ? 'todos' : 'inactivo'))}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Agentes inactivos</span>
                <span className="crm-kpi-value">{stats.inactivos.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">Deshabilitados o sin acceso</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--red">
                <XCircle size={20} />
              </span>
            </button>
          </section>

          {/* Barra de búsqueda y filtros */}
          <section className="crm-filters-card" aria-label="Buscador y filtros de agentes">
            <div className="crm-filters-top">
              <div className="crm-search-wrapper">
                <Search className="crm-search-icon" size={18} />
                <input
                  type="text"
                  value={globalFilter}
                  onChange={e => setGlobalFilter(e.target.value)}
                  placeholder="Buscar por nombre, correo, RFC o aseguradora..."
                  className="crm-search-input"
                />
              </div>

              <button
                type="button"
                className="crm-btn-clear"
                disabled={!(filtroEstado !== 'todos' || filtroEmpresa !== 'todos' || ordenamiento !== 'reciente' || globalFilter !== '')}
                onClick={() => {
                  setFiltroEstado('todos');
                  setFiltroEmpresa('todos');
                  setOrdenamiento('reciente');
                  setGlobalFilter('');
                }}
              >
                <FilterX size={16} />
                Limpiar filtros
              </button>
            </div>

            <div className="crm-filters-grid crm-filters-grid--cols-3">
              <div className="crm-filter-field">
                <label htmlFor="agentes-filter-orden">Ordenar por</label>
                <select
                  id="agentes-filter-orden"
                  value={ordenamiento}
                  onChange={(e) => setOrdenamiento(e.target.value)}
                  className="crm-filter-control"
                >
                  <option value="reciente">Más reciente</option>
                  <option value="antiguo">Más antiguo</option>
                  <option value="nombre">Por nombre</option>
                </select>
              </div>

              <div className="crm-filter-field">
                <label htmlFor="agentes-filter-estatus">Estatus</label>
                <select
                  id="agentes-filter-estatus"
                  value={filtroEstado}
                  onChange={(e) => setFiltroEstado(e.target.value)}
                  className="crm-filter-control"
                >
                  <option value="todos">Todos los estados</option>
                  <option value="activo">Activos</option>
                  <option value="inactivo">Inactivos</option>
                </select>
              </div>

              <div className="crm-filter-field">
                <label htmlFor="agentes-filter-empresa">Aseguradora</label>
                <select
                  id="agentes-filter-empresa"
                  value={filtroEmpresa}
                  onChange={(e) => setFiltroEmpresa(e.target.value)}
                  className="crm-filter-control"
                >
                  <option value="todos">Todas las aseguradoras</option>
                  {empresas.filter(e => e !== 'todos').map(empresa => (
                    <option key={empresa} value={empresa}>{empresa}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="crm-filters-meta">
              <span>
                Mostrando <strong>{datosFiltrados.length.toLocaleString('es-MX')}</strong> de{' '}
                <strong>{data.length.toLocaleString('es-MX')}</strong> agentes
              </span>
            </div>
          </section>

          {/* Tabla de agentes */}
          <div className="agents-table-container">
            <div className="agents-table-header">
              <h2 className="agents-table-title">Lista de Agentes</h2>
            </div>
            <div className="agents-table-responsive">
              <table className="agents-table">
                <thead>
                  {table.getHeaderGroups().map(hg => (
                    <tr key={hg.id}>

                      {hg.headers.map(header => (
                        <th key={header.id} style={header.column.id === "nombreCompleto" ? { position: "relative" } : undefined} className={`agents-table-head${header.column.id === 'actions' ? ' crm-actions-header' : ''}`} onClick={header.column.getToggleSortingHandler()}>
                          {header.column.id === "nombreCompleto" && <RecordPageCheckbox controller={exportController} />}
                          <div className="agents-table-head-content">
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {header.column.getCanSort() && (
                              <ArrowUpDown size={14} className="agents-sort-icon" />
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.length > 0 ? (
                    table.getRowModel().rows.map(row => (
                      <tr key={row.id} className="agents-table-row">

                        {row.getVisibleCells().map(cell => (
                          <td key={cell.id} style={cell.column.id === "nombreCompleto" ? { position: "relative" } : undefined} className={`agents-table-cell${cell.column.id === 'actions' ? ' crm-actions-cell' : ''}`}>
                            {cell.column.id === "nombreCompleto" && <RecordRowCheckbox controller={exportController} id={row.original.id} />}
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={columns.length} className="agents-table-empty">
                        <div className="agents-empty-state">
                          <Users size={48} className="agents-empty-icon" />
                          <p className="agents-empty-text">No se encontraron agentes</p>
                          <p className="agents-empty-subtext">Intenta con otros filtros</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Paginación */}
            <div className="agents-pagination">
              <p className="agents-pagination-info">
                Mostrando {table.getRowModel().rows.length} de {datosFiltrados.length} registros
              </p>

              <div className="agents-pagination-right">
                <label className="agents-page-size">
                  <span>Registros por página</span>
                  <select
                    value={table.getState().pagination.pageSize}
                    onChange={(e) => {
                      table.setPageSize(Number(e.target.value));
                      table.setPageIndex(0);
                    }}
                  >
                    {[5, 8, 10, 20, 50].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="agents-pagination-controls">
                  <button
                    onClick={() => table.previousPage()}
                    disabled={!table.getCanPreviousPage()}
                    className="agents-pagination-button"
                    aria-label="Página anterior"
                  >
                    <ChevronLeft size={18} />
                  </button>

                  <label className="agents-page-picker">
                    <span>Página</span>
                    <select
                      value={table.getState().pagination.pageIndex + 1}
                      onChange={(e) => table.setPageIndex(Number(e.target.value) - 1)}
                    >
                      {Array.from(
                        { length: Math.max(1, table.getPageCount()) },
                        (_, index) => (
                          <option key={index + 1} value={index + 1}>
                            {index + 1}
                          </option>
                        )
                      )}
                    </select>
                    <span>de {Math.max(1, table.getPageCount())}</span>
                  </label>

                  <button
                    onClick={() => table.nextPage()}
                    disabled={!table.getCanNextPage()}
                    className="agents-pagination-button"
                    aria-label="Página siguiente"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Modal de Agregar/Editar */}
      <AnimatePresence>
        {(agentToEdit || isAddModalOpen) && (
          <Dialog as="div" className="agents-modal agents-drawer" onClose={() => { setAgentToEdit(null); setIsAddModalOpen(false); }} open={true}>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="agents-modal-overlay agents-drawer-overlay"
            />
            <div className="agents-modal-container agents-drawer-container">
              <Dialog.Panel
                as={motion.div}
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="agents-modal-panel agents-drawer-panel"
              >
                <div className="agents-modal-header">
                  <h2 className="agents-modal-title">{agentToEdit ? 'Editar Agente' : 'Agregar Nuevo Agente'}</h2>
                  <button type="button" onClick={() => {setAgentToEdit(null); setIsAddModalOpen(false);}} className="agents-modal-close" aria-label="Cerrar">
                    <X size={18}/>
                  </button>
                </div>
                {apiError && <p className="agents-empty-subtext">{apiError}</p>}
                <div className="agents-modal-form crm-modal-scroll">
                  <section className="crm-modal-section">
                    <div className="crm-modal-section-head">
                      <User size={16} />
                      <span>Información del agente</span>
                    </div>
                    <div className="agents-grid-3">
                      <ModalInput label="Cédula" icon={<User size={15}/>} value={formData.cedula} onChange={(e) => setFormData({ ...formData, cedula: e.target.value })} />
                      <ModalInput label="Nombre" icon={<User size={15}/>} value={formData.nombre} onChange={(e) => setFormData({ ...formData, nombre: e.target.value })} />
                      <ModalInput label="Apellido" icon={<User size={15}/>} value={formData.apellido} onChange={(e) => setFormData({ ...formData, apellido: e.target.value })} />
                      <ModalInput label="Email" icon={<Mail size={15}/>} value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                      <ModalInput label="Teléfono" icon={<Phone size={15}/>} value={formData.telefono} onChange={(e) => setFormData({ ...formData, telefono: e.target.value })} />
                      <ModalInput label="Ciudad" icon={<MapPin size={15}/>} value={formData.ciudad} onChange={(e) => setFormData({ ...formData, ciudad: e.target.value })} />
                      <ModalInput label="Estado" icon={<MapPin size={15}/>} value={formData.estado} onChange={(e) => setFormData({ ...formData, estado: e.target.value })} />
                      <ModalInput label="CURP" icon={<User size={15}/>} value={formData.curp} onChange={(e) => setFormData({ ...formData, curp: e.target.value })} />
                      <ModalInput label="RFC" icon={<User size={15}/>} value={formData.rfc} onChange={(e) => setFormData({ ...formData, rfc: e.target.value })} />
                      <div className="agents-modal-input-group">
                        <label className="agents-modal-input-label">Status</label>
                        <div className="agents-modal-input-wrapper">
                          <span className="agents-modal-input-icon"><Filter size={15} /></span>
                          <select className="agents-modal-input-field" value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })}>
                            <option value="activo">activo</option>
                            <option value="inactivo">inactivo</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="crm-modal-section">
                    <div className="crm-modal-section-head">
                      <Building size={16} />
                      <span>Claves por aseguradora</span>
                    </div>
                    {formData.claves.map((clave, idx) => (
                      <div key={idx} className="agents-clave-card">
                        <div className="agents-modal-input-group">
                          <label className="agents-modal-input-label">Aseguradora</label>
                          <div className="agents-modal-input-wrapper">
                            <span className="agents-modal-input-icon"><Building size={15} /></span>
                            <select
                              className="agents-modal-input-field"
                              value={clave.aseguradora_id}
                              onChange={(e) => {
                                const next = [...formData.claves];
                                next[idx].aseguradora_id = e.target.value;
                                setFormData({ ...formData, claves: next });
                              }}
                            >
                              <option value="">Selecciona</option>
                              {aseguradoras.map((a) => (
                                <option key={a.id} value={a.id}>{a.nombre}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <ModalInput
                          label="Clave agente"
                          icon={<User size={15} />}
                          value={clave.clave_agente}
                          onChange={(e) => {
                            const next = [...formData.claves];
                            next[idx].clave_agente = e.target.value;
                            setFormData({ ...formData, claves: next });
                          }}
                        />
                      </div>
                    ))}
                    <div>
                      <button
                        type="button"
                        className="agents-add-clave-btn"
                        onClick={() => setFormData({
                          ...formData,
                          claves: [...formData.claves, { aseguradora_id: '', clave_agente: '' }],
                        })}
                      >
                        + Agregar clave
                      </button>
                    </div>
                  </section>
                </div>
                <div className="agents-modal-actions">
                  <button onClick={() => {setAgentToEdit(null); setIsAddModalOpen(false);}} className="agents-modal-cancel">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="agents-modal-confirm"
                    disabled={saving}
                    onClick={async () => {
                      try {
                        const workspaceId = getActiveWorkspaceId();
                        if (!workspaceId) {
                          setApiError('Falta workspace activo. Cierra sesión y vuelve a entrar.');
                          return;
                        }
                        if (!formData.cedula || !formData.nombre) {
                          setApiError('Cédula y nombre son obligatorios.');
                          return;
                        }
                        setSaving(true);
                        setApiError('');
                        const path = agentToEdit
                          ? `/agentes_workspace/${agentToEdit.id}`
                          : '/agentes_workspace';
                        const method = agentToEdit ? 'PUT' : 'POST';
                        const payload = {
                          workspace_id: workspaceId,
                          status: formData.status,
                          agente: {
                            cedula: formData.cedula,
                            nombre: formData.nombre,
                            apellido: formData.apellido || null,
                            email: formData.email || null,
                            telefono: formData.telefono || null,
                            fecha_nacimiento: formData.fecha_nacimiento || null,
                            curp: formData.curp || null,
                            rfc: formData.rfc || null,
                            estado: formData.estado || null,
                            ciudad: formData.ciudad || null,
                            direccion: formData.direccion || null,
                            fecha_alta: formData.fecha_alta || null,
                            activo: formData.status === 'activo',
                            foto_url: null,
                          },
                          claves: formData.claves
                            .filter((c) => c.aseguradora_id && c.clave_agente)
                            .map((c) => ({
                              aseguradora_id: Number(c.aseguradora_id),
                              clave_agente: c.clave_agente,
                            })),
                        };
                        await apiFetch(path, {
                          method,
                          body: JSON.stringify(payload),
                        });
                        setAgentToEdit(null);
                        setIsAddModalOpen(false);
                        await fetchAgentes();
                      } catch (error) {
                        console.error(error);
                        setApiError(
                          error instanceof ApiError
                            ? error.message
                            : 'Error de conexión con el servidor.'
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    {saving ? 'Guardando...' : 'Guardar Cambios'}
                  </button>
                </div>
              </Dialog.Panel>
            </div>
          </Dialog>
        )}
      </AnimatePresence>

      {/* Modal de Eliminar */}
      <AnimatePresence>
        {agentToDelete && (
          <Dialog as="div" className="agents-modal" onClose={() => setAgentToDelete(null)} open={true}>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="agents-modal-overlay agents-modal-overlay-delete" />
            <div className="agents-modal-container">
              <Dialog.Panel className="agents-modal-panel agents-modal-panel-delete">
                <div className="agents-delete-icon">
                  <AlertTriangle size={40} />
                </div>
                <h3 className="agents-delete-title">¿Eliminar Agente?</h3>
                <p className="agents-delete-text">
                  Vas a eliminar a {agentToDelete?.nombreCompleto || 'este agente'}. Esta acción no se puede deshacer.
                </p>
                <button 
                  onClick={async () => {
                    if (!agentToDelete) return;
                    try {
                      setApiError('');
                      await apiFetch(`/agentes_workspace/${agentToDelete.id}`, {
                        method: 'DELETE',
                      });
                      setData((prev) => prev.filter((a) => a.id !== agentToDelete.id));
                      setAgentToDelete(null);
                    } catch (error) {
                      console.error(error);
                      setApiError(
                        error instanceof ApiError
                          ? error.message
                          : 'Error de conexión con el servidor.'
                      );
                    }
                  }} 
                  className="agents-delete-confirm"
                >
                  Eliminar Ahora
                </button>
                <button onClick={() => setAgentToDelete(null)} className="agents-delete-cancel">
                  Cancelar
                </button>
              </Dialog.Panel>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </div>
  );
}

function ModalInput({ label, icon, className = '', ...props }) {
  return (
    <div className={`agents-modal-input-group ${className}`}>
      <label className="agents-modal-input-label">{label}</label>
      <div className="agents-modal-input-wrapper">
        <span className="agents-modal-input-icon">{icon}</span>
        <input {...props} className="agents-modal-input-field" />
      </div>
    </div>
  );
}