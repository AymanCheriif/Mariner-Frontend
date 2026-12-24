import { Box, Modal, IconButton, Autocomplete, TextField, Button, ButtonGroup, Chip, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { ColDef } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-quartz.css';
import { AgGridReact, CustomCellRendererProps } from 'ag-grid-react';
import dayjs, { Dayjs } from 'dayjs';
import { FC, useEffect, useMemo, useRef, useState } from 'react';
import { AppButton, DocumentViewer, ModalHeaderActions, TableStateOverlay, getModalContainerSx } from '~components/atoms';
import { buildPdfFileName, classes, previewPdfBlobFile } from '~helpers';
import { useGetCargoCategories } from '~hooks/cargoTaxonomy';
import { useTranslation } from '~i18n';
import { API_BASE_URL } from '~services/urls';
import { addShipService } from '~services/addShip';
import { ShipDTO } from '~services/addShip/types';
import styles from './ShipsTable.module.css';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import DescriptionIcon from '@mui/icons-material/Description';
import InfoIcon from '@mui/icons-material/Info';
import PhoneIcon from '@mui/icons-material/Phone';
import EmailIcon from '@mui/icons-material/Email';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { Tooltip } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';

const ADD_SHIP = 'add-ship';

interface ShipRow {
	id?: string;
	name: string;
	imo: string;
	dwt: string;
	boardingPort: string;
	agent: string;
	berthingDate?: string;
	createdAt?: string;
	remarksAndFacts?: string;
	receivers: string;
	fournisseurs: string;
	occurrenceCount: number;
	shipDocuments: string[];
	charterDocuments: string[];
	receiverDocuments: string[];
	cargoCategory?: string;
}

const normalizeShipName = (name?: string) => (name || '').trim().toLowerCase();

const formatDateDDMMYYYY = (value?: string) => {
	if (!value) {
		return '—';
	}

	const parsed = dayjs(value);
	return parsed.isValid() ? parsed.format('DD-MM-YYYY') : '—';
};

const formatBerthingDate = formatDateDDMMYYYY;

const mapShipDtoToShipRow = (dto: ShipDTO, occurrenceMap: Map<string, number>): ShipRow => {
	const uniqueReceivers = Array.from(
		new Set((dto.cargoes || []).map((c) => c?.receiverName?.trim()).filter(Boolean))
	) as string[];
	const uniqueFournisseurs = Array.from(
		new Set((dto.cargoes || []).map((c) => c?.fournisseurName?.trim()).filter(Boolean))
	) as string[];
	const fallbackCount = occurrenceMap.get(normalizeShipName(dto.name)) ?? 1;
	const occurrenceCount =
		typeof dto.occurrenceCount === 'number' && dto.occurrenceCount > 0 ? dto.occurrenceCount : fallbackCount;

	return {
		id: dto.id,
		name: dto.name,
		imo: dto.imo,
		dwt: dto.dwt,
		boardingPort: dto.boardingPort,
		agent: dto.agent || 'NAVLION',
		berthingDate: dto.berthingDate,
		createdAt: dto.createdAt,
		remarksAndFacts: dto.remarksAndFacts,
		receivers: uniqueReceivers.length > 0 ? uniqueReceivers.join(', ') : '—',
		fournisseurs: uniqueFournisseurs.length > 0 ? uniqueFournisseurs.join(', ') : '—',
		occurrenceCount,
		shipDocuments: dto.shipDocuments,
		charterDocuments: dto.charterDocuments,
		receiverDocuments: dto.receiverDocuments,
		cargoCategory:
			dto.cargoes && dto.cargoes.length > 0
				? Array.from(new Set(dto.cargoes.map((c: any) => c.category).filter(Boolean))).join(', ')
				: '',
	};
};

const renderShipName = (params: CustomCellRendererProps<ShipRow>) => {
	const count = params.data?.occurrenceCount ?? 1;
	return (
		<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, width: '100%' }}>
			<Box
				component="span"
				sx={{
					overflow: 'hidden',
					textOverflow: 'ellipsis',
					whiteSpace: 'nowrap',
				}}
			>
				{params.value}
			</Box>
			{count >= 2 && (
				<Tooltip title={`This ship has ${count} recorded calls`} arrow>
					<Box
						component="span"
						sx={{
							display: 'inline-flex',
							alignItems: 'center',
							px: 0.75,
							py: 0.15,
							borderRadius: '999px',
							fontSize: '11px',
							fontWeight: 700,
							lineHeight: 1.4,
							backgroundColor: '#e3f2fd',
							color: '#1565c0',
							border: '1px solid #90caf9',
							flexShrink: 0,
							cursor: 'default',
						}}
					>
						×{count}
					</Box>
				</Tooltip>
			)}
		</Box>
	);
};

const renderInfo = (params: CustomCellRendererProps<ShipRow>) => {
	const text = (params.value as string | undefined)?.trim();
	if (!text) {
		return <span style={{ color: '#94a3b8' }}>—</span>;
	}
	return (
		<Tooltip title={text} arrow placement="top-start">
			<Box
				component="span"
				sx={{
					display: 'block',
					overflow: 'hidden',
					textOverflow: 'ellipsis',
					whiteSpace: 'nowrap',
					maxWidth: '100%',
					cursor: 'default',
				}}
			>
				{text}
			</Box>
		</Tooltip>
	);
};

const renderImo = (data: CustomCellRendererProps<ShipRow>) => {
	const [openCargoesModal, setOpenCargoesModal] = useState(false);
	const [isCargoesModalFullscreen, setIsCargoesModalFullscreen] = useState(false);
	const shipData = data.context.shipDtoMap.get(data.data?.id);

	const handleDoubleClick = () => {
		setOpenCargoesModal(true);
	};

	const handleCloseCargoesModal = () => {
		setIsCargoesModalFullscreen(false);
		setOpenCargoesModal(false);
	};

	const handleCargoesModalClose = (_event: object, reason: 'backdropClick' | 'escapeKeyDown') => {
		if (reason === 'escapeKeyDown' && isCargoesModalFullscreen) {
			setIsCargoesModalFullscreen(false);
			return;
		}

		handleCloseCargoesModal();
	};

	// Calculate total tonnage for this ship
	const calculateTotalTonnage = () => {
		if (!shipData?.cargoes) return 0;
		return shipData.cargoes.reduce((sum: number, cargo: any) => {
			const tonnage = parseFloat(cargo.tonnage || '0');
			return sum + (isNaN(tonnage) ? 0 : tonnage);
		}, 0);
	};

	// Export ship cargoes to PDF
	const handleExportCargosPdf = async () => {
		try {
			const token = localStorage.getItem('ACCESS_TOKEN');
			const url = `${API_BASE_URL}/ships/${shipData.id}/export/pdf`;
			const response = await fetch(url, {
				method: 'GET',
				headers: {
					'Accept': 'application/pdf',
					...(token ? { 'Authorization': `Bearer ${token}` } : {}),
				},
			});
			if (!response.ok) throw new Error('Failed to export PDF');
			const blob = await response.blob();
			previewPdfBlobFile(blob, buildPdfFileName('Ship', [shipData.name, `IMO_${shipData.imo}`, 'cargoes']));
			data.context.showToast?.('PDF exported successfully', 'success');
		} catch (err) {
			console.error('Failed to export PDF:', err);
			data.context.showToast?.('Failed to export PDF', 'error');
		}
	};

	if (!shipData) {
		return <span>{data.value}</span>;
	}

	const shipSummaryItems = [
		{ label: 'IMO', value: shipData.imo },
		{ label: 'Agent', value: shipData.agent || 'N/A' },
		{ label: 'Port', value: shipData.boardingPort || 'N/A' },
		{
			label: 'Date',
			value: shipData.berthingDate ? dayjs(shipData.berthingDate).format('DD/MM/YYYY') : 'N/A',
		},
	].filter((item) => Boolean(item.value));

	return (
		<>
			<span
				onDoubleClick={handleDoubleClick}
				style={{
					cursor: 'pointer',
					textDecoration: 'underline',
					color: '#1976d2',
				}}
			>
				{data.value}
			</span>

			{/* Cargoes Modal */}
			<Modal
				open={openCargoesModal}
				onClose={handleCargoesModalClose}
				aria-labelledby="cargoes-modal-title"
				aria-describedby="cargoes-modal-description"
			>
				<Box sx={getModalContainerSx(isCargoesModalFullscreen, 1100)}>
					<Box
						sx={{
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'center',
							mb: 3,
						}}
					>
						<Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
							<h2
								id="cargoes-modal-title"
								style={{
									margin: 0,
									fontSize: '22px',
									fontWeight: 600,
								}}
							>
								{shipData.name} - Cargoes
							</h2>
							<Box
								sx={{
									display: 'flex',
									flexWrap: 'wrap',
									gap: 1,
								}}
							>
								{shipSummaryItems.map((item) => (
									<Box
										key={item.label}
										sx={{
											display: 'inline-flex',
											alignItems: 'center',
											gap: 0.75,
											px: 1.25,
											py: 0.5,
											borderRadius: '999px',
											backgroundColor: '#f5f7fb',
											border: '1px solid #e2e8f0',
											fontSize: '13px',
										}}
									>
										<Box component="span" sx={{ fontWeight: 700, color: '#334155' }}>
											{item.label}:
										</Box>
										<Box component="span" sx={{ color: '#475569' }}>
											{item.value}
										</Box>
									</Box>
								))}
							</Box>
						</Box>
						<ModalHeaderActions
							isFullscreen={isCargoesModalFullscreen}
							onToggleFullscreen={() => setIsCargoesModalFullscreen((prev) => !prev)}
							onClose={handleCloseCargoesModal}
						/>
					</Box>

					{/* Total Tonnage Display */}
					<Box
						sx={{
							mb: 2,
							p: 2,
							bgcolor: '#f5f5f5',
							borderRadius: 2,
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'center',
						}}
					>
						<Box>
							<strong style={{ fontSize: '16px' }}>Total Tonnage:</strong>
							<span style={{ fontSize: '18px', fontWeight: 600, marginLeft: '12px', color: '#1976d2' }}>
								{calculateTotalTonnage().toLocaleString()} MT
							</span>
						</Box>
						<Box>
							<strong>Total Cargoes:</strong>
							<span style={{ marginLeft: '8px' }}>{shipData.cargoes?.length || 0}</span>
						</Box>
					</Box>

					<Box sx={{ mt: 2 }}>
						{shipData.cargoes && shipData.cargoes.length > 0 ? (
							<table
								style={{
									width: '100%',
									borderCollapse: 'collapse',
									fontSize: '14px',
									border: '1px solid rgba(224, 224, 224, 1)',
								}}
							>
								<thead>
									<tr>
										<th
											style={{
												padding: '8px',
												textAlign: 'left',
												backgroundColor: '#f5f5f5',
												borderBottom: '1px solid rgba(224, 224, 224, 1)',
											}}
										>
											Type
										</th>
										<th
											style={{
												padding: '8px',
												textAlign: 'left',
												backgroundColor: '#f5f5f5',
												borderBottom: '1px solid rgba(224, 224, 224, 1)',
											}}
										>
											Category
										</th>
										<th
											style={{
												padding: '8px',
												textAlign: 'left',
												backgroundColor: '#f5f5f5',
												borderBottom: '1px solid rgba(224, 224, 224, 1)',
											}}
										>
											Sub Category
										</th>
										<th
											style={{
												padding: '8px',
												textAlign: 'left',
												backgroundColor: '#f5f5f5',
												borderBottom: '1px solid rgba(224, 224, 224, 1)',
											}}
										>
											Tonnage
										</th>
										<th
											style={{
												padding: '8px',
												textAlign: 'left',
												backgroundColor: '#f5f5f5',
												borderBottom: '1px solid rgba(224, 224, 224, 1)',
											}}
										>
											Receiver
										</th>
										<th
											style={{
												padding: '8px',
												textAlign: 'left',
												backgroundColor: '#f5f5f5',
												borderBottom: '1px solid rgba(224, 224, 224, 1)',
											}}
										>
											Fournisseur
										</th>
									</tr>
								</thead>
								<tbody>
									{shipData.cargoes.map((cargo: any, idx: number) => (
										<tr key={idx} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa' }}>
											<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
												{cargo.type || 'N/A'}
											</td>
											<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
												{cargo.category || 'N/A'}
											</td>
											<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
												{cargo.subCategory || 'N/A'}
											</td>
											<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
												{cargo.tonnage || 'N/A'}
											</td>
											<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
												{cargo.receiverName || 'N/A'}
											</td>
											<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
												{cargo.fournisseurName || 'N/A'}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						) : (
							<Box sx={{ color: 'text.secondary', fontStyle: 'italic' }}>No cargoes available</Box>
						)}
					</Box>

					<Box
						sx={{
							display: 'flex',
							justifyContent: 'flex-end',
							gap: 2,
							mt: 3,
						}}
					>
						<AppButton
							onClick={handleExportCargosPdf}
							value="Export PDF"
							variant="contained"
							sx={{
								minWidth: '120px',
								fontWeight: 600,
								borderRadius: '8px',
								textTransform: 'none',
							}}
						/>
						<AppButton
							onClick={handleCloseCargoesModal}
							value="Close"
							variant="outlined"
							sx={{
								minWidth: '120px',
								fontWeight: 600,
								borderRadius: '8px',
								textTransform: 'none',
							}}
						/>
					</Box>
				</Box>
			</Modal>
		</>
	);
};

const renderAgent = (data: CustomCellRendererProps<ShipRow>) => {
	const [openAgentModal, setOpenAgentModal] = useState(false);
	const [isAgentModalFullscreen, setIsAgentModalFullscreen] = useState(false);
	const [agentShips, setAgentShips] = useState<ShipDTO[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [isExportingPdf, setIsExportingPdf] = useState(false);
	const agentName = data.value || 'NAVLION';

	const handleAgentClick = async () => {
		setIsAgentModalFullscreen(false);
		setOpenAgentModal(true);
		setIsLoading(true);
		try {
			const ships = await addShipService.getShipsByAgent(agentName);
			setAgentShips(ships);
		} catch (error) {
			console.error('Failed to fetch agent ships:', error);
			data.context.showToast?.('Failed to load agent ships', 'error');
		} finally {
			setIsLoading(false);
		}
	};

	const handleCloseAgentModal = () => {
		setIsAgentModalFullscreen(false);
		setOpenAgentModal(false);
	};

	const handleAgentModalClose = (_event: object, reason: 'backdropClick' | 'escapeKeyDown') => {
		if (reason === 'escapeKeyDown' && isAgentModalFullscreen) {
			setIsAgentModalFullscreen(false);
			return;
		}

		handleCloseAgentModal();
	};

	const calculateTotalTonnage = () => {
		return agentShips.reduce((sum, ship) => {
			const dwt = parseFloat(ship.dwt || '0');
			return sum + (isNaN(dwt) ? 0 : dwt);
		}, 0);
	};

	const calculateTotalCargoes = () => {
		return agentShips.reduce((sum, ship) => sum + (ship.cargoes?.length || 0), 0);
	};

	const handleExportPdf = async () => {
		try {
			setIsExportingPdf(true);
			await addShipService.exportShipsByAgentPDF(agentName);
			data.context.showToast?.('PDF exported successfully', 'success');
		} catch (error) {
			console.error('Failed to export agent ships PDF:', error);
			data.context.showToast?.('Failed to export PDF', 'error');
		} finally {
			setIsExportingPdf(false);
		}
	};

	return (
		<>
			<span
				onClick={handleAgentClick}
				style={{
					cursor: 'pointer',
					textDecoration: 'underline',
					color: '#1976d2',
				}}
			>
				{agentName}
			</span>

			{/* Agent Details Modal */}
			<Modal
				open={openAgentModal}
				onClose={handleAgentModalClose}
				aria-labelledby="agent-modal-title"
			>
				<Box sx={getModalContainerSx(isAgentModalFullscreen, 1200)}>
					<Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
						<h2 id="agent-modal-title" style={{ margin: 0, fontSize: '22px', fontWeight: 600 }}>
							Agent: {agentName}
						</h2>
						<ModalHeaderActions
							isFullscreen={isAgentModalFullscreen}
							onToggleFullscreen={() => setIsAgentModalFullscreen((prev) => !prev)}
							onClose={handleCloseAgentModal}
						/>
					</Box>

					{isLoading ? (
						<Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
							<Box className="loading-spinner" />
						</Box>
					) : (
						<>
							{/* Statistics */}
							<Box sx={{ mb: 3, p: 2, bgcolor: '#f5f5f5', borderRadius: 2, display: 'flex', gap: 4 }}>
								<Box>
									<strong>Total Ships:</strong>
									<span style={{ marginLeft: '8px', fontSize: '18px', fontWeight: 600, color: '#1976d2' }}>
										{agentShips.length}
									</span>
								</Box>
								<Box>
									<strong>Total DWT:</strong>
									<span style={{ marginLeft: '8px', fontSize: '18px', fontWeight: 600, color: '#1976d2' }}>
										{calculateTotalTonnage().toLocaleString()} MT
									</span>
								</Box>
								<Box>
									<strong>Total Cargoes:</strong>
									<span style={{ marginLeft: '8px', fontSize: '18px', fontWeight: 600, color: '#1976d2' }}>
										{calculateTotalCargoes()}
									</span>
								</Box>
							</Box>

							{/* Ships List */}
							<Box sx={{ mt: 2 }}>
								{agentShips.length > 0 ? (
									<table
										style={{
											width: '100%',
											borderCollapse: 'collapse',
											fontSize: '14px',
											border: '1px solid rgba(224, 224, 224, 1)',
										}}
									>
										<thead>
											<tr>
												<th style={{ padding: '8px', textAlign: 'left', backgroundColor: '#f5f5f5', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
													Ship Name
												</th>
												<th style={{ padding: '8px', textAlign: 'left', backgroundColor: '#f5f5f5', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
													IMO
												</th>
												<th style={{ padding: '8px', textAlign: 'left', backgroundColor: '#f5f5f5', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
													DWT
												</th>
												<th style={{ padding: '8px', textAlign: 'left', backgroundColor: '#f5f5f5', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
													Port
												</th>
												<th style={{ padding: '8px', textAlign: 'left', backgroundColor: '#f5f5f5', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
													Date
												</th>
												<th style={{ padding: '8px', textAlign: 'left', backgroundColor: '#f5f5f5', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
													Cargoes
												</th>
											</tr>
										</thead>
										<tbody>
											{agentShips.map((ship, idx) => (
												<tr key={ship.id} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa' }}>
													<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
														{ship.name}
													</td>
													<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
														{ship.imo}
													</td>
													<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
														{ship.dwt}
													</td>
													<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
														{ship.boardingPort}
													</td>
													<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
														{formatBerthingDate(ship.berthingDate)}
													</td>
													<td style={{ padding: '8px', borderBottom: '1px solid rgba(224, 224, 224, 1)' }}>
														{ship.cargoes?.length || 0}
													</td>
												</tr>
											))}
										</tbody>
									</table>
								) : (
									<Box sx={{ color: 'text.secondary', fontStyle: 'italic' }}>No ships found for this agent</Box>
								)}
							</Box>

							<Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 3, gap: 2 }}>
								<AppButton
									onClick={handleExportPdf}
									value="Export PDF"
									loading={isExportingPdf}
									variant="contained"
									sx={{
										minWidth: '120px',
										fontWeight: 600,
										borderRadius: '8px',
										textTransform: 'none',
									}}
								/>
								<AppButton
									onClick={handleCloseAgentModal}
									value="Close"
									variant="outlined"
									sx={{
										minWidth: '120px',
										fontWeight: 600,
										borderRadius: '8px',
										textTransform: 'none',
									}}
								/>
							</Box>
						</>
					)}
				</Box>
			</Modal>
		</>
	);
};

const renderActions = (data: CustomCellRendererProps<ShipRow>) => {
	const t = useTranslation();
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const [isDeleting, setIsDeleting] = useState(false);
	const [openDeleteModal, setOpenDeleteModal] = useState(false);
	const [openDocumentsModal, setOpenDocumentsModal] = useState(false);
	const [openInfoModal, setOpenInfoModal] = useState(false);
	const [isDeleteModalFullscreen, setIsDeleteModalFullscreen] = useState(false);
	const [isDocumentsModalFullscreen, setIsDocumentsModalFullscreen] = useState(false);
	const [isInfoModalFullscreen, setIsInfoModalFullscreen] = useState(false);

	const shipData = data.context.shipDtoMap.get(data.data?.id);

	if (!shipData) {
		return null;
	}

	const handleDeleteConfirm = async () => {
		try {
			setIsDeleting(true);
			await addShipService.deleteShip(shipData.id);
			setOpenDeleteModal(false);
			queryClient.invalidateQueries({ queryKey: [ADD_SHIP] });
			data.context.showToast?.(`Ship ${shipData.name} has been successfully deleted`, 'success');
		} catch (error) {
			console.error('Failed to delete ship:', error);
			setOpenDeleteModal(false);
			const msg = `Failed to delete ship: ${error instanceof Error ? error.message : 'Unknown error'}`;
			data.context.showToast?.(msg, 'error');
		} finally {
			setIsDeleting(false);
		}
	};

	const handleDeleteCancel = () => {
		setIsDeleteModalFullscreen(false);
		setOpenDeleteModal(false);
	};

	const handleDeleteModalClose = (_event: object, reason: 'backdropClick' | 'escapeKeyDown') => {
		if (reason === 'escapeKeyDown' && isDeleteModalFullscreen) {
			setIsDeleteModalFullscreen(false);
			return;
		}

		handleDeleteCancel();
	};

	const handleUpdate = () => {
		navigate(`/report/update/${shipData.id}`);
	};

	const handleViewDocuments = () => {
		setIsDocumentsModalFullscreen(false);
		setOpenDocumentsModal(true);
	};

	const handleCloseDocumentsModal = () => {
		setIsDocumentsModalFullscreen(false);
		setOpenDocumentsModal(false);
	};

	const handleDocumentsModalClose = (_event: object, reason: 'backdropClick' | 'escapeKeyDown') => {
		if (reason === 'escapeKeyDown' && isDocumentsModalFullscreen) {
			setIsDocumentsModalFullscreen(false);
			return;
		}

		handleCloseDocumentsModal();
	};

	const handleViewInfo = () => {
		setIsInfoModalFullscreen(false);
		setOpenInfoModal(true);
	};

	const handleCloseInfoModal = () => {
		setIsInfoModalFullscreen(false);
		setOpenInfoModal(false);
	};

	const handleInfoModalClose = (_event: object, reason: 'backdropClick' | 'escapeKeyDown') => {
		if (reason === 'escapeKeyDown' && isInfoModalFullscreen) {
			setIsInfoModalFullscreen(false);
			return;
		}

		handleCloseInfoModal();
	};

	const handlePrintShipDetails = async () => {
		try {
			const token = localStorage.getItem('ACCESS_TOKEN');
			const url = `${API_BASE_URL}/ships/${shipData.id}/export/pdf`;
			const response = await fetch(url, {
				method: 'GET',
				headers: {
					'Accept': 'application/pdf',
					...(token ? { 'Authorization': `Bearer ${token}` } : {}),
				},
			});
			if (!response.ok) throw new Error('Failed to generate PDF');
			const blob = await response.blob();
			const urlBlob = window.URL.createObjectURL(blob);
			window.open(urlBlob, '_blank'); // Open in new tab for printing
			data.context.showToast?.('Ship details opened for printing', 'success');
		} catch (err) {
			console.error('Failed to generate ship details:', err);
			data.context.showToast?.('Failed to generate ship details', 'error');
		}
	};

	return (
		<>
			<Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
				<Tooltip title={t('common.edit')} arrow>
					<Box
						sx={{
							backgroundColor: 'transparent',
							borderRadius: '8px',
							width: '36px',
							height: '36px',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							boxShadow: '0',
							transition: 'all 0.2s ease',
							'&:hover': {
								transform: 'translateY(0px)',
								backgroundColor: 'white',
							},
							cursor: 'pointer',
						}}
						onClick={handleUpdate}
						aria-label={t('common.edit')}
					>
						<EditIcon sx={{ color: 'green', fontSize: '20px' }} />
					</Box>
				</Tooltip>
				<Tooltip title={t('common.delete')} arrow>
					<Box
						sx={{
							backgroundColor: 'transparent',
							borderRadius: '8px',
							width: '36px',
							height: '36px',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							boxShadow: '',
							transition: 'all 0.2s ease',
							'&:hover': {
								transform: 'translateY(0px)',
								backgroundColor: 'white',
							},
							cursor: isDeleting ? 'default' : 'pointer',
							opacity: isDeleting ? 0.7 : 1,
						}}
						onClick={() => !isDeleting && setOpenDeleteModal(true)}
						aria-label={t('common.delete')}
					>
						<DeleteIcon sx={{ color: 'red', fontSize: '20px' }} />
					</Box>
				</Tooltip>
				<Tooltip title="View Documents" arrow>
					<Box
						sx={{
							backgroundColor: 'transparent',
							borderRadius: '8px',
							width: '36px',
							height: '36px',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							boxShadow: '',
							transition: 'all 0.2s ease',
							'&:hover': {
								transform: 'translateY(0px)',
								backgroundColor: 'white',
							},
							cursor: 'pointer',
						}}
						onClick={handleViewDocuments}
						aria-label="View Documents"
					>
						<DescriptionIcon sx={{ color: '#1976d2', fontSize: '20px' }} />
					</Box>
				</Tooltip>
				<Tooltip title="View Contact Info" arrow>
					<Box
						sx={{
							backgroundColor: 'transparent',
							borderRadius: '8px',
							width: '36px',
							height: '36px',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							boxShadow: '',
							transition: 'all 0.2s ease',
							'&:hover': {
								transform: 'translateY(0px)',
								backgroundColor: 'white',
							},
							cursor: 'pointer',
						}}
						onClick={handleViewInfo}
						aria-label="View Contact Info"
					>
						<InfoIcon sx={{ color: '#9c27b0', fontSize: '20px' }} />
					</Box>
				</Tooltip>
			</Box>

			{/* Confirmation Modal */}
			<Modal
				open={openDeleteModal}
				onClose={handleDeleteModalClose}
				aria-labelledby="delete-ship-modal-title"
				aria-describedby="delete-ship-modal-description"
			>
				<Box sx={getModalContainerSx(isDeleteModalFullscreen, 480, '92vh')}>
					<ModalHeaderActions
						isFullscreen={isDeleteModalFullscreen}
						onToggleFullscreen={() => setIsDeleteModalFullscreen((prev) => !prev)}
						onClose={handleDeleteCancel}
						sx={{ position: 'absolute', top: 16, right: 16, zIndex: 1 }}
					/>
					<Box
						sx={{
							display: 'flex',
							flexDirection: 'column',
							alignItems: 'center',
							gap: 2,
							mb: 3,
						}}
					>
						<Box
							sx={{
								backgroundColor: '#ffebee',
								borderRadius: '50%',
								width: '64px',
								height: '64px',
								display: 'flex',
								alignItems: 'center',
								justifyContent: 'center',
								mb: 1,
							}}
						>
							<DeleteIcon sx={{ color: '#f44336', fontSize: '32px' }} />
						</Box>
						<Box sx={{ textAlign: 'center' }}>
							<h2
								id="delete-ship-modal-title"
								style={{
									margin: '0 0 8px 0',
									fontSize: '24px',
									fontWeight: 600,
								}}
							>
								Delete Ship
							</h2>
							<p
								id="delete-ship-modal-description"
								style={{
									margin: 0,
									color: 'rgba(0, 0, 0, 0.6)',
									fontSize: '16px',
								}}
							>
								Are you sure you want to delete this ship <strong>{shipData.name}</strong>? This action cannot be
								undone.
							</p>
						</Box>
					</Box>
					<Box
						sx={{
							display: 'flex',
							justifyContent: 'center',
							gap: 2,
							mt: 3,
						}}
					>
						<AppButton
							onClick={handleDeleteCancel}
							value="Cancel"
							variant="outlined"
							sx={{
								minWidth: '120px',
								fontWeight: 600,
								borderRadius: '8px',
								textTransform: 'none',
							}}
						/>
						<AppButton
							onClick={handleDeleteConfirm}
							value="Yes, Delete"
							color="error"
							disabled={isDeleting}
							startIcon={isDeleting ? <span className="loading-spinner" /> : undefined}
							sx={{
								minWidth: '120px',
								fontWeight: 600,
								borderRadius: '8px',
								textTransform: 'none',
								backgroundColor: '#f44336',
								'&:hover': {
									backgroundColor: '#d32f2f',
								},
							}}
						/>
					</Box>
				</Box>
			</Modal>

			{/* Documents Modal */}
			<Modal
				open={openDocumentsModal}
				onClose={handleDocumentsModalClose}
				aria-labelledby="documents-modal-title"
				aria-describedby="documents-modal-description"
			>
				<Box sx={getModalContainerSx(isDocumentsModalFullscreen, 880)}>
					<Box
						sx={{
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'center',
							mb: 3,
						}}
					>
						<h2
							id="documents-modal-title"
							style={{
								margin: 0,
								fontSize: '22px',
								fontWeight: 600,
							}}
						>
							{shipData.name} - Documents
						</h2>
						<ModalHeaderActions
							isFullscreen={isDocumentsModalFullscreen}
							onToggleFullscreen={() => setIsDocumentsModalFullscreen((prev) => !prev)}
							onClose={handleCloseDocumentsModal}
						/>
					</Box>

					<Box
						sx={{
							display: 'flex',
							flexDirection: 'column',
							gap: 4,
						}}
					>
						{/* Ship Documents */}
						<Box>
							<h3 style={{ fontSize: '18px', marginTop: 0, marginBottom: '12px' }}>Ship Documents</h3>
							{shipData.shipDocuments && shipData.shipDocuments.length > 0 ? (
								<Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
									{shipData.shipDocuments.map((documentId: string, index: number) => (
										<DocumentViewer key={documentId} id={documentId} filename={`ship-document-${index + 1}`} />
									))}
								</Box>
							) : (
								<Box sx={{ color: 'text.secondary', fontStyle: 'italic' }}>No ship documents available</Box>
							)}
						</Box>

						{/* Charter Documents */}
						<Box>
							<h3 style={{ fontSize: '18px', marginTop: 0, marginBottom: '12px' }}>Charter Documents</h3>
							{shipData.charterDocuments && shipData.charterDocuments.length > 0 ? (
								<Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
									{shipData.charterDocuments.map((documentId: string, index: number) => (
										<DocumentViewer key={documentId} id={documentId} filename={`charter-document-${index + 1}`} />
									))}
								</Box>
							) : (
								<Box sx={{ color: 'text.secondary', fontStyle: 'italic' }}>No charter documents available</Box>
							)}
						</Box>

						{/* Receiver Documents */}
						<Box>
							<h3 style={{ fontSize: '18px', marginTop: 0, marginBottom: '12px' }}>Receiver Documents</h3>
							{shipData.receiverDocuments && shipData.receiverDocuments.length > 0 ? (
								<Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
									{shipData.receiverDocuments.map((documentId: string, index: number) => (
										<DocumentViewer key={documentId} id={documentId} filename={`receiver-document-${index + 1}`} />
									))}
								</Box>
							) : (
								<Box sx={{ color: 'text.secondary', fontStyle: 'italic' }}>No receiver documents available</Box>
							)}
						</Box>
					</Box>

					<Box
						sx={{
							display: 'flex',
							justifyContent: 'flex-end',
							mt: 3,
						}}
					>
						<AppButton
							onClick={handleCloseDocumentsModal}
							value="Close"
							variant="outlined"
							sx={{
								minWidth: '120px',
								fontWeight: 600,
								borderRadius: '8px',
								textTransform: 'none',
							}}
						/>
					</Box>
				</Box>
			</Modal>

			{/* Contact Info Modal */}
			<Modal
				open={openInfoModal}
				onClose={handleInfoModalClose}
				aria-labelledby="info-modal-title"
				aria-describedby="info-modal-description"
			>
				<Box sx={getModalContainerSx(isInfoModalFullscreen, 880)}>
					<Box
						sx={{
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'center',
							mb: 3,
						}}
					>
						<h2
							id="info-modal-title"
							style={{
								margin: 0,
								fontSize: '22px',
								fontWeight: 600,
							}}
						>
							{shipData.name} - Contact Information
						</h2>
						<ModalHeaderActions
							isFullscreen={isInfoModalFullscreen}
							onToggleFullscreen={() => setIsInfoModalFullscreen((prev) => !prev)}
							onClose={handleCloseInfoModal}
						/>
					</Box>

					<Box
						sx={{
							display: 'flex',
							flexDirection: 'column',
							gap: 3,
						}}
					>
						{/* Ship Owner */}
						<Box
							sx={{
								p: 3,
								bgcolor: '#f5f5f5',
								borderRadius: '12px',
							}}
						>
							<h3 style={{ fontSize: '18px', marginTop: 0, marginBottom: '16px', color: '#1976d2' }}>Ship Owner</h3>
							{shipData.shipOwner ? (
								<Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
									{shipData.shipOwner.name && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Name:</strong>
											<span>{shipData.shipOwner.name}</span>
										</Box>
									)}
									{shipData.shipOwner.email && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Email:</strong>
											<span>{shipData.shipOwner.email}</span>
											<Tooltip title="Send Email" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#EA4335',
														'&:hover': {
															backgroundColor: 'rgba(234, 67, 53, 0.1)',
														},
													}}
													onClick={() => {
														window.location.href = `mailto:${shipData.shipOwner.email}`;
													}}
												>
													<EmailIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
									{shipData.shipOwner.phoneFixe && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Phone Fixe:</strong>
											<span>{shipData.shipOwner.phoneFixe}</span>
											<Tooltip title="Call" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#1976d2',
														'&:hover': {
															backgroundColor: 'rgba(25, 118, 210, 0.1)',
														},
													}}
													onClick={() => window.open(`tel:${shipData.shipOwner.phoneFixe}`, '_blank')}
												>
													<PhoneIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
									{shipData.shipOwner.phoneMobile && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Phone Mobile:</strong>
											<span>{shipData.shipOwner.phoneMobile}</span>
											<Tooltip title="Call via WhatsApp" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#25D366',
														'&:hover': {
															backgroundColor: 'rgba(37, 211, 102, 0.1)',
														},
													}}
													onClick={() =>
														window.open(
															`https://wa.me/${shipData.shipOwner.phoneMobile.replace(/[^0-9]/g, '')}`,
															'_blank'
														)
													}
												>
													<WhatsAppIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
								</Box>
							) : (
								<Box sx={{ color: 'text.secondary', fontStyle: 'italic' }}>No ship owner information available</Box>
							)}
						</Box>

						{/* Operation Department */}
						<Box
							sx={{
								p: 3,
								bgcolor: '#f5f5f5',
								borderRadius: '12px',
							}}
						>
							<h3 style={{ fontSize: '18px', marginTop: 0, marginBottom: '16px', color: '#2e7d32' }}>
								Operation Department
							</h3>
							{shipData.operationDepart ? (
								<Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
									{shipData.operationDepart.name && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Name:</strong>
											<span>{shipData.operationDepart.name}</span>
										</Box>
									)}
									{shipData.operationDepart.email && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Email:</strong>
											<span>{shipData.operationDepart.email}</span>
											<Tooltip title="Send Email" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#EA4335',
														'&:hover': {
															backgroundColor: 'rgba(234, 67, 53, 0.1)',
														},
													}}
													onClick={() => {
														window.location.href = `mailto:${shipData.operationDepart.email}`;
													}}
												>
													<EmailIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
									{shipData.operationDepart.phoneFixe && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Phone Fixe:</strong>
											<span>{shipData.operationDepart.phoneFixe}</span>
											<Tooltip title="Call" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#1976d2',
														'&:hover': {
															backgroundColor: 'rgba(25, 118, 210, 0.1)',
														},
													}}
													onClick={() => window.open(`tel:${shipData.operationDepart.phoneFixe}`, '_blank')}
												>
													<PhoneIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
									{shipData.operationDepart.phoneMobile && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Phone Mobile:</strong>
											<span>{shipData.operationDepart.phoneMobile}</span>
											<Tooltip title="Call via WhatsApp" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#25D366',
														'&:hover': {
															backgroundColor: 'rgba(37, 211, 102, 0.1)',
														},
													}}
													onClick={() =>
														window.open(
															`https://wa.me/${shipData.operationDepart.phoneMobile.replace(/[^0-9]/g, '')}`,
															'_blank'
														)
													}
												>
													<WhatsAppIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
								</Box>
							) : (
								<Box sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
									No operation department information available
								</Box>
							)}
						</Box>

						{/* Chartering Department */}
						<Box
							sx={{
								p: 3,
								bgcolor: '#f5f5f5',
								borderRadius: '12px',
							}}
						>
							<h3 style={{ fontSize: '18px', marginTop: 0, marginBottom: '16px', color: '#9c27b0' }}>
								Chartering Department
							</h3>
							{shipData.chartingDepart ? (
								<Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
									{shipData.chartingDepart.name && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Name:</strong>
											<span>{shipData.chartingDepart.name}</span>
										</Box>
									)}
									{shipData.chartingDepart.email && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Email:</strong>
											<span>{shipData.chartingDepart.email}</span>
											<Tooltip title="Send Email" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#EA4335',
														'&:hover': {
															backgroundColor: 'rgba(234, 67, 53, 0.1)',
														},
													}}
													onClick={() => {
														window.location.href = `mailto:${shipData.chartingDepart.email}`;
													}}
												>
													<EmailIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
									{shipData.chartingDepart.phoneFixe && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Phone Fixe:</strong>
											<span>{shipData.chartingDepart.phoneFixe}</span>
											<Tooltip title="Call" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#1976d2',
														'&:hover': {
															backgroundColor: 'rgba(25, 118, 210, 0.1)',
														},
													}}
													onClick={() => window.open(`tel:${shipData.chartingDepart.phoneFixe}`, '_blank')}
												>
													<PhoneIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
									{shipData.chartingDepart.phoneMobile && (
										<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
											<strong>Phone Mobile:</strong>
											<span>{shipData.chartingDepart.phoneMobile}</span>
											<Tooltip title="Call via WhatsApp" arrow>
												<IconButton
													size="small"
													sx={{
														color: '#25D366',
														'&:hover': {
															backgroundColor: 'rgba(37, 211, 102, 0.1)',
														},
													}}
													onClick={() =>
														window.open(
															`https://wa.me/${shipData.chartingDepart.phoneMobile.replace(/[^0-9]/g, '')}`,
															'_blank'
														)
													}
												>
													<WhatsAppIcon fontSize="small" />
												</IconButton>
											</Tooltip>
										</Box>
									)}
								</Box>
							) : (
								<Box sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
									No chartering department information available
								</Box>
							)}
						</Box>
					</Box>

					<Box
						sx={{
							display: 'flex',
							justifyContent: 'flex-end',
							gap: 2,
							mt: 3,
						}}
					>
						<AppButton
							onClick={handlePrintShipDetails}
							value="Print Details"
							variant="contained"
							sx={{
								minWidth: '120px',
								fontWeight: 600,
								borderRadius: '8px',
								textTransform: 'none',
							}}
						/>
						<AppButton
							onClick={handleCloseInfoModal}
							value="Close"
							variant="outlined"
							sx={{
								minWidth: '120px',
								fontWeight: 600,
								borderRadius: '8px',
								textTransform: 'none',
							}}
						/>
					</Box>
				</Box>
			</Modal>
		</>
	);
};

interface ShipsTableProps {
	data: ShipDTO[] | undefined;
	isLoading: boolean;
	selectedShipName?: string;
	setSelectedShipName?: (name: string) => void;
	selectedPort: string;
	setSelectedPort: (port: string) => void;
	selectedReceiver: string;
	setSelectedReceiver: (receiver: string) => void;
	selectedFournisseur?: string;
	setSelectedFournisseur?: (fournisseur: string) => void;
	selectedSubCategory: string;
	setSelectedSubCategory: (subCategory: string) => void;
	selectedCategory: string;
	setSelectedCategory: (category: string) => void;
	onlyRecurring?: boolean;
	setOnlyRecurring?: (value: boolean) => void;
	dateFilterMode?: 'all' | 'range';
	setDateFilterMode?: (mode: 'all' | 'range') => void;
	dateFrom: Dayjs | null;
	setDateFrom: (date: Dayjs | null) => void;
	dateTo: Dayjs | null;
	setDateTo: (date: Dayjs | null) => void;
	onLastYear: () => void;
	onThisYear: () => void;
	onClearDates: () => void;
	dwtFrom: string;
	setDwtFrom: (value: string) => void;
	dwtTo: string;
	setDwtTo: (value: string) => void;
	showToast: (message: string, severity: 'success' | 'error') => void;
}

export const ShipsTable: FC<ShipsTableProps> = ({
	data,
	isLoading,
	selectedShipName = '',
	setSelectedShipName,
	selectedPort,
	setSelectedPort,
	selectedReceiver,
	setSelectedReceiver,
	selectedFournisseur = '',
	setSelectedFournisseur,
	selectedSubCategory,
	setSelectedSubCategory,
	selectedCategory,
	setSelectedCategory,
	onlyRecurring = false,
	setOnlyRecurring,
	dateFilterMode = 'all',
	setDateFilterMode,
	dateFrom,
	setDateFrom,
	dateTo,
	setDateTo,
	onLastYear,
	onThisYear,
	onClearDates,
	dwtFrom,
	setDwtFrom,
	dwtTo,
	setDwtTo,
	showToast,
}) => {
	const t = useTranslation();
	const gridRef = useRef<AgGridReact>(null);
	const [isExportingPdf, setIsExportingPdf] = useState(false);
	const [displayedRowCount, setDisplayedRowCount] = useState(0);
	const { data: cargoCategories = [] } = useGetCargoCategories();

	const shipDtoMap = useMemo(() => {
		const map = new Map<string, ShipDTO>();
		data?.forEach((ship) => {
			if (ship.id) map.set(ship.id, ship);
		});
		return map;
	}, [data]);

	const occurrenceMap = useMemo(() => {
		const counts = new Map<string, number>();
		data?.forEach((ship) => {
			const key = normalizeShipName(ship.name);
			if (key) {
				counts.set(key, (counts.get(key) ?? 0) + 1);
			}
		});
		return counts;
	}, [data]);

	const availableShips = useMemo(() => {
		const ships = new Set<string>();
		data?.forEach((ship) => {
			if (ship.name?.trim()) {
				ships.add(ship.name.trim());
			}
		});
		return Array.from(ships).sort();
	}, [data]);

	const availablePorts = useMemo(() => {
		const ports = new Set<string>();
		data?.forEach((ship) => {
			if (ship.boardingPort) {
				ports.add(ship.boardingPort);
			}
		});
		return Array.from(ports).sort();
	}, [data]);

	const availableCategories = useMemo(() => {
		const cats = new Set<string>();
		data?.forEach((ship) => {
			ship.cargoes?.forEach((c) => {
				if (c?.category) cats.add(c.category);
			});
		});
		// fallback to taxonomy values if no ship data is currently loaded
		if (cats.size === 0) {
			cargoCategories.forEach((category) => cats.add(category.name));
		}
		return Array.from(cats).sort();
	}, [cargoCategories, data]);

	const availableReceivers = useMemo(() => {
		const receivers = new Set<string>();
		data?.forEach((ship) => {
			ship.cargoes?.forEach((c) => {
				if (c?.receiverName) receivers.add(c.receiverName);
			});
		});
		return Array.from(receivers).sort();
	}, [data]);

	const availableFournisseurs = useMemo(() => {
		const fournisseurs = new Set<string>();
		data?.forEach((ship) => {
			ship.cargoes?.forEach((c) => {
				if (c?.fournisseurName) fournisseurs.add(c.fournisseurName);
			});
		});
		return Array.from(fournisseurs).sort();
	}, [data]);

	const availableSubCategories = useMemo(() => {
		const subCats = new Set<string>();
		data?.forEach((ship) => {
			ship.cargoes?.forEach((c) => {
				if (c?.subCategory) subCats.add(c.subCategory);
			});
		});
		return Array.from(subCats).sort();
	}, [data]);

	const rowData: ShipRow[] = useMemo(() => {
		let filteredData = data?.map((dto) => mapShipDtoToShipRow(dto, occurrenceMap)) ?? [];

		if (onlyRecurring) {
			filteredData = filteredData.filter((ship) => ship.occurrenceCount >= 2);
		}

		// Only client-side DWT filtering (not available server-side)
		if (dwtFrom || dwtTo) {
			filteredData = filteredData.filter((ship) => {
				const dwtValue = parseFloat(ship.dwt || '0');
				const fromValue = dwtFrom ? parseFloat(dwtFrom) : -Infinity;
				const toValue = dwtTo ? parseFloat(dwtTo) : Infinity;

				return dwtValue >= fromValue && dwtValue <= toValue;
			});
		}

		return filteredData;
	}, [data, occurrenceMap, onlyRecurring, dwtFrom, dwtTo]);

	const handleShipNameFilterChange = (_event: any, newValue: string | null) => {
		setSelectedShipName?.(newValue || '');
	};

	const handlePortFilterChange = (_event: any, newValue: string | null) => {
		setSelectedPort(newValue || '');
	};

	const handleCategoryFilterChange = (_event: any, newValue: string | null) => {
		setSelectedCategory(newValue || '');
	};

	const handleReceiverFilterChange = (_event: any, newValue: string | null) => {
		setSelectedReceiver(newValue || '');
	};

	const handleFournisseurFilterChange = (_event: any, newValue: string | null) => {
		setSelectedFournisseur?.(newValue || '');
	};

	const handleSubCategoryFilterChange = (_event: any, newValue: string | null) => {
		setSelectedSubCategory(newValue || '');
	};

	const handleDateModeChange = (_event: React.MouseEvent<HTMLElement>, newMode: 'all' | 'range' | null) => {
		if (!newMode) return;
		if (newMode === 'all') {
			onClearDates();
		} else {
			setDateFilterMode?.('range');
		}
	};

	const handleDwtFromChange = (event: React.ChangeEvent<HTMLInputElement>) => {
		setDwtFrom(event.target.value);
	};

	const handleDwtToChange = (event: React.ChangeEvent<HTMLInputElement>) => {
		setDwtTo(event.target.value);
	};

	const getVisibleShipIds = () => {
		const visibleShipIds: string[] = [];
		gridRef.current?.api.forEachNodeAfterFilterAndSort((node) => {
			const shipId = node.data?.id;
			if (shipId) {
				visibleShipIds.push(shipId);
			}
		});
		return visibleShipIds;
	};

	const updateDisplayedRowCount = () => {
		setDisplayedRowCount(gridRef.current?.api.getDisplayedRowCount() ?? rowData.length);
	};

	useEffect(() => {
		const frameId = window.requestAnimationFrame(updateDisplayedRowCount);
		return () => window.cancelAnimationFrame(frameId);
	}, [rowData]);

	const handleClearAllFilters = () => {
		setSelectedShipName?.('');
		setSelectedPort('');
		setSelectedReceiver('');
		setSelectedFournisseur?.('');
		setSelectedSubCategory('');
		setSelectedCategory('');
		setOnlyRecurring?.(false);
		setDwtFrom('');
		setDwtTo('');
		onClearDates();
		gridRef.current?.api.setFilterModel(null);
		window.requestAnimationFrame(updateDisplayedRowCount);
	};

	const hasActiveFilters =
		Boolean(selectedShipName) ||
		Boolean(selectedPort) ||
		Boolean(selectedReceiver) ||
		Boolean(selectedFournisseur) ||
		Boolean(selectedSubCategory) ||
		Boolean(selectedCategory) ||
		onlyRecurring ||
		Boolean(dwtFrom) ||
		Boolean(dwtTo) ||
		Boolean(dateFrom) ||
		Boolean(dateTo) ||
		Boolean(gridRef.current?.api.isAnyFilterPresent());

	const exportPdfData = async () => {
		try {
			setIsExportingPdf(true);
			const visibleShipIds = getVisibleShipIds();
			const hasClientSideExportFilters =
				Boolean(selectedShipName) ||
				Boolean(selectedFournisseur) ||
				onlyRecurring ||
				Boolean(dwtFrom) ||
				Boolean(dwtTo) ||
				Boolean(gridRef.current?.api.isAnyFilterPresent());

			if (visibleShipIds.length === 0) {
				showToast('No ships match the current filters.', 'error');
				return;
			}

			await addShipService.exportShipsPDF(
				selectedPort || undefined,
				selectedReceiver || undefined,
				selectedSubCategory || undefined,
				false,
				dateFilterMode === 'range' && dateFrom ? dateFrom.format('YYYY-MM-DD') : undefined,
				dateFilterMode === 'range' && dateTo ? dateTo.format('YYYY-MM-DD') : undefined,
				selectedCategory || undefined,
				hasClientSideExportFilters ? visibleShipIds : undefined,
				buildPdfFileName('Report', [
					selectedShipName ? `ship_${selectedShipName}` : undefined,
					selectedCategory ? `category_${selectedCategory}` : undefined,
					selectedSubCategory ? `subcategory_${selectedSubCategory}` : undefined,
					selectedReceiver ? `receiver_${selectedReceiver}` : undefined,
					selectedFournisseur ? `fournisseur_${selectedFournisseur}` : undefined,
					selectedPort ? `port_${selectedPort}` : undefined,
					onlyRecurring ? 'recurring' : undefined,
					dateFilterMode === 'range' && dateFrom ? `from_${dateFrom.format('YYYY-MM-DD')}` : undefined,
					dateFilterMode === 'range' && dateTo ? `to_${dateTo.format('YYYY-MM-DD')}` : undefined,
					dwtFrom ? `dwt_from_${dwtFrom}` : undefined,
					dwtTo ? `dwt_to_${dwtTo}` : undefined,
					hasClientSideExportFilters ? `${visibleShipIds.length}_ships` : undefined,
				])
			);
		} catch (error) {
			console.error('Error exporting PDF:', error);
			showToast('Failed to export PDF. Please try again.', 'error');
		} finally {
			setIsExportingPdf(false);
		}
	};

	const colDefs: ColDef<ShipRow>[] = useMemo(
		() => [
			{
				field: 'name',
				headerName: t('form.shipName.label'),
				pinned: true,
				minWidth: 200,
				cellRenderer: renderShipName,
			},
			{ field: 'imo', headerName: t('form.shipImo.label'), cellRenderer: renderImo },
			{ field: 'dwt', headerName: t('form.dwt.label') },
			{ field: 'cargoCategory', headerName: 'Cargaison Category' },
			{ field: 'receivers', headerName: 'Receivers', minWidth: 160 },
			{ field: 'fournisseurs', headerName: 'Fournisseurs', minWidth: 160 },
			{ field: 'agent', headerName: t('form.agent.label'), cellRenderer: renderAgent },
			{ field: 'boardingPort', headerName: t('form.boardingPort.label') },
			{
				field: 'berthingDate',
				headerName: t('form.BerthingDate.label'),
				valueFormatter: (params) => formatDateDDMMYYYY(params.value),
			},
			{
				field: 'createdAt',
				headerName: 'Date saisie',
				valueFormatter: (params) => formatDateDDMMYYYY(params.value),
			},
			{
				field: 'remarksAndFacts',
				headerName: 'Info',
				minWidth: 160,
				cellRenderer: renderInfo,
			},
			{
				headerName: t('common.actions'),
				cellRenderer: renderActions,
				sortable: false,
				filter: false,
				pinned: 'right',
				width: 180,
			},
		],
		[t]
	);

	return (
		<div className={classes('ag-theme-quartz', styles.container)} style={{ height: 680, position: 'relative' }}>
			<Box
				sx={{
					display: 'flex',
					flexDirection: 'column',
					gap: 1.5,
					mb: 2,
					p: 1.5,
					borderRadius: 2,
					backgroundColor: '#f8fafc',
					border: '1px solid #e2e8f0',
				}}
			>
				{/* Row 1: Date Mode ("Tout" vs "Par dates") + Recurring toggle + Reset All + Export PDF */}
				<Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
					<Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
						<ToggleButtonGroup
							size="small"
							color="primary"
							value={dateFilterMode}
							exclusive
							onChange={handleDateModeChange}
							aria-label="Date filter mode"
						>
							<ToggleButton value="all" sx={{ textTransform: 'none', fontWeight: 600, px: 2 }}>
								Tout
							</ToggleButton>
							<ToggleButton value="range" sx={{ textTransform: 'none', fontWeight: 600, px: 2 }}>
								Par dates
							</ToggleButton>
						</ToggleButtonGroup>

						{dateFilterMode === 'range' && (
							<>
								<LocalizationProvider dateAdapter={AdapterDayjs}>
									<DatePicker
										label="Date From"
										value={dateFrom}
										onChange={(newValue) => setDateFrom(newValue)}
										slotProps={{
											textField: {
												size: 'small',
												sx: { minWidth: 150, backgroundColor: '#ffffff' },
											},
										}}
									/>
									<DatePicker
										label="Date To"
										value={dateTo}
										onChange={(newValue) => setDateTo(newValue)}
										slotProps={{
											textField: {
												size: 'small',
												sx: { minWidth: 150, backgroundColor: '#ffffff' },
											},
										}}
									/>
								</LocalizationProvider>

								<ButtonGroup size="small" variant="outlined">
									<Button onClick={onThisYear} sx={{ textTransform: 'none' }}>
										This Year
									</Button>
									<Button onClick={onLastYear} sx={{ textTransform: 'none' }}>
										Last Year
									</Button>
								</ButtonGroup>
							</>
						)}

						<Chip
							label="Recurring (≥ 2)"
							clickable
							color={onlyRecurring ? 'primary' : 'default'}
							variant={onlyRecurring ? 'filled' : 'outlined'}
							onClick={() => setOnlyRecurring?.(!onlyRecurring)}
							sx={{ fontWeight: 600 }}
						/>
					</Box>

					<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
						<Button
							size="small"
							variant="outlined"
							color="warning"
							onClick={handleClearAllFilters}
							disabled={!hasActiveFilters}
							sx={{ textTransform: 'none', fontWeight: 600 }}
						>
							Reset All
						</Button>
						<AppButton
							variant="outlined"
							value={t('common.exportPdf')}
							className={styles.tableExportButton}
							loading={isExportingPdf}
							onClick={exportPdfData}
						/>
					</Box>
				</Box>

				{/* Row 2: Combinable Multi-Criteria Filters */}
				<Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
					<Autocomplete
						size="small"
						freeSolo
						options={availableShips}
						value={selectedShipName || ''}
						onChange={handleShipNameFilterChange}
						onInputChange={(_event, newInputValue, reason) => {
							if (reason === 'input' || reason === 'clear') {
								setSelectedShipName?.(newInputValue || '');
							}
						}}
						renderInput={(params) => (
							<TextField {...params} label="Ship" placeholder={t('common.search')} sx={{ backgroundColor: '#ffffff' }} />
						)}
						sx={{ minWidth: 180, flex: '1 1 180px', maxWidth: 240 }}
						noOptionsText={t('common.noOptions')}
						clearText={t('common.clear')}
						openText={t('common.open')}
						closeText={t('common.close')}
					/>
					<Autocomplete
						size="small"
						options={availableReceivers}
						value={selectedReceiver || null}
						onChange={handleReceiverFilterChange}
						renderInput={(params) => (
							<TextField {...params} label="Receiver" placeholder={t('common.search')} sx={{ backgroundColor: '#ffffff' }} />
						)}
						sx={{ minWidth: 180, flex: '1 1 180px', maxWidth: 240 }}
						noOptionsText={t('common.noOptions')}
						clearText={t('common.clear')}
						openText={t('common.open')}
						closeText={t('common.close')}
					/>
					<Autocomplete
						size="small"
						options={availableFournisseurs}
						value={selectedFournisseur || null}
						onChange={handleFournisseurFilterChange}
						renderInput={(params) => (
							<TextField {...params} label="Fournisseur" placeholder={t('common.search')} sx={{ backgroundColor: '#ffffff' }} />
						)}
						sx={{ minWidth: 180, flex: '1 1 180px', maxWidth: 240 }}
						noOptionsText={t('common.noOptions')}
						clearText={t('common.clear')}
						openText={t('common.open')}
						closeText={t('common.close')}
					/>
					<Autocomplete
						size="small"
						options={availableSubCategories}
						value={selectedSubCategory || null}
						onChange={handleSubCategoryFilterChange}
						renderInput={(params) => (
							<TextField
								{...params}
								label={t('form.subCategory.label')}
								placeholder={t('common.search')}
								sx={{ backgroundColor: '#ffffff' }}
							/>
						)}
						sx={{ minWidth: 160, flex: '1 1 160px', maxWidth: 220 }}
						noOptionsText={t('common.noOptions')}
						clearText={t('common.clear')}
						openText={t('common.open')}
						closeText={t('common.close')}
					/>
					<Autocomplete
						size="small"
						options={availableCategories}
						value={selectedCategory || null}
						onChange={handleCategoryFilterChange}
						renderInput={(params) => (
							<TextField {...params} label="Category" placeholder={t('common.search')} sx={{ backgroundColor: '#ffffff' }} />
						)}
						sx={{ minWidth: 150, flex: '1 1 150px', maxWidth: 200 }}
						noOptionsText={t('common.noOptions')}
						clearText={t('common.clear')}
						openText={t('common.open')}
						closeText={t('common.close')}
					/>
					<Autocomplete
						size="small"
						options={availablePorts}
						value={selectedPort || null}
						onChange={handlePortFilterChange}
						renderInput={(params) => (
							<TextField
								{...params}
								label={t('form.boardingPort.label')}
								placeholder={t('common.search')}
								sx={{ backgroundColor: '#ffffff' }}
							/>
						)}
						sx={{ minWidth: 150, flex: '1 1 150px', maxWidth: 200 }}
						noOptionsText={t('common.noOptions')}
						clearText={t('common.clear')}
						openText={t('common.open')}
						closeText={t('common.close')}
					/>
					<TextField
						size="small"
						type="number"
						label={t('form.dwt.from')}
						value={dwtFrom}
						onChange={handleDwtFromChange}
						sx={{ minWidth: 100, maxWidth: 130, backgroundColor: '#ffffff' }}
						inputProps={{ min: 0 }}
					/>
					<TextField
						size="small"
						type="number"
						label={t('form.dwt.to')}
						value={dwtTo}
						onChange={handleDwtToChange}
						sx={{ minWidth: 100, maxWidth: 130, backgroundColor: '#ffffff' }}
						inputProps={{ min: 0 }}
					/>
				</Box>
			</Box>

			<Box sx={{ position: 'relative', height: 'calc(100% - 140px)' }}>
				<AgGridReact
					ref={gridRef}
					rowData={rowData}
					columnDefs={colDefs}
					defaultColDef={{
						filter: true,
					}}
					columnHoverHighlight
					pagination
					paginationPageSize={20}
					paginationPageSizeSelector={[15, 20, 30, 50, 100]}
					context={{ shipDtoMap, showToast }}
					onFilterChanged={updateDisplayedRowCount}
					onModelUpdated={updateDisplayedRowCount}
				/>
				{isLoading ? <TableStateOverlay mode="loading" message="Loading ship report..." /> : null}
				{!isLoading && displayedRowCount === 0 ? (
					<TableStateOverlay
						mode="empty"
						message={hasActiveFilters ? 'No ships match the current filters.' : 'No ship reports available yet.'}
						onClear={hasActiveFilters ? handleClearAllFilters : undefined}
					/>
				) : null}
			</Box>
		</div>
	);
};
