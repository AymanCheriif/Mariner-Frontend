import { FC, useMemo, useState } from 'react';
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	Card,
	CardContent,
	CircularProgress,
	Divider,
	FormControl,
	Grid,
	InputLabel,
	MenuItem,
	Paper,
	Select,
	SelectChangeEvent,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	Tooltip,
	Typography,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import DirectionsBoatIcon from '@mui/icons-material/DirectionsBoat';
import SailingIcon from '@mui/icons-material/Sailing';
import RepeatIcon from '@mui/icons-material/Repeat';
import ScaleIcon from '@mui/icons-material/Scale';
import { Dayjs } from 'dayjs';
import { useGetShipStatistics } from '~hooks/statistics';
import { StatBucketDTO, StatisticsFilters, statisticsService } from '~services/statistics';

export interface StatisticsViewProps {
	showToast: (message: string, severity: 'success' | 'error') => void;
	dateFrom?: Dayjs | null;
	dateTo?: Dayjs | null;
}

const formatNumber = (value: number): string =>
	new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);

interface HorizontalBarChartCardProps {
	title: string;
	subtitle?: string;
	buckets: StatBucketDTO[];
	barColor: string;
	emptyMessage?: string;
	maxItems?: number;
}

const HorizontalBarChartCard: FC<HorizontalBarChartCardProps> = ({
	title,
	subtitle,
	buckets,
	barColor,
	emptyMessage = 'No data available for the selected filters.',
	maxItems = 10,
}) => {
	const displayed = useMemo(() => buckets.slice(0, maxItems), [buckets, maxItems]);
	const maxTonnage = useMemo(
		() => Math.max(...displayed.map((b) => b.totalTonnage), 0),
		[displayed]
	);

	return (
		<Card variant="outlined" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
			<CardContent sx={{ flex: 1 }}>
				<Typography variant="subtitle1" fontWeight={600} gutterBottom>
					{title}
				</Typography>
				{subtitle && (
					<Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
						{subtitle}
					</Typography>
				)}

				{displayed.length === 0 ? (
					<Box sx={{ py: 4, textAlign: 'center' }}>
						<Typography variant="body2" color="text.secondary">
							{emptyMessage}
						</Typography>
					</Box>
				) : (
					<Stack spacing={1.5}>
						{displayed.map((bucket) => {
							const widthPercent =
								maxTonnage > 0 ? Math.max((bucket.totalTonnage / maxTonnage) * 100, 2) : 0;

							return (
								<Box key={bucket.label}>
									<Box
										sx={{
											display: 'flex',
											justifyContent: 'space-between',
											alignItems: 'baseline',
											gap: 1,
											mb: 0.5,
										}}
									>
										<Tooltip title={bucket.label} placement="top-start">
											<Typography
												variant="body2"
												fontWeight={500}
												noWrap
												sx={{ maxWidth: '55%' }}
											>
												{bucket.label}
											</Typography>
										</Tooltip>
										<Typography variant="caption" color="text.secondary" noWrap>
											<strong>{formatNumber(bucket.totalTonnage)} MT</strong> · {bucket.shipCalls}{' '}
											{bucket.shipCalls === 1 ? 'call' : 'calls'} · {bucket.cargoCount}{' '}
											{bucket.cargoCount === 1 ? 'cargo' : 'cargoes'}
										</Typography>
									</Box>
									<Box
										sx={{
											width: '100%',
											height: 10,
											borderRadius: 1,
											bgcolor: 'action.hover',
											overflow: 'hidden',
										}}
									>
										<Box
											sx={{
												width: `${widthPercent}%`,
												height: '100%',
												bgcolor: barColor,
												borderRadius: 1,
												transition: 'width 0.3s ease',
											}}
										/>
									</Box>
								</Box>
							);
						})}
					</Stack>
				)}
			</CardContent>
		</Card>
	);
};

export const StatisticsView: FC<StatisticsViewProps> = ({ showToast, dateFrom, dateTo }) => {
	const [selectedYear, setSelectedYear] = useState<string>('');
	const [selectedReceiver, setSelectedReceiver] = useState<string | null>(null);
	const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
	const [isExporting, setIsExporting] = useState(false);

	const filters: StatisticsFilters = useMemo(
		() => ({
			year: selectedYear ? Number(selectedYear) : undefined,
			receiverName: selectedReceiver || undefined,
			company: selectedCompany || undefined,
			dateFrom: dateFrom ? dateFrom.format('YYYY-MM-DD') : undefined,
			dateTo: dateTo ? dateTo.format('YYYY-MM-DD') : undefined,
		}),
		[selectedYear, selectedReceiver, selectedCompany, dateFrom, dateTo]
	);

	const { data, isLoading, isError } = useGetShipStatistics(filters);

	const receiverOptions = useMemo(() => {
		const set = new Set<string>();
		data?.byReceiver.forEach((b) => {
			if (b.label) set.add(b.label);
		});
		data?.breakdown.forEach((row) => {
			if (row.receiverName) set.add(row.receiverName);
		});
		if (selectedReceiver) set.add(selectedReceiver);
		return Array.from(set).sort((a, b) => a.localeCompare(b));
	}, [data, selectedReceiver]);

	const companyOptions = useMemo(() => {
		const set = new Set<string>();
		data?.byCompany.forEach((b) => {
			if (b.label) set.add(b.label);
		});
		data?.breakdown.forEach((row) => {
			if (row.companyName) set.add(row.companyName);
		});
		if (selectedCompany) set.add(selectedCompany);
		return Array.from(set).sort((a, b) => a.localeCompare(b));
	}, [data, selectedCompany]);

	const yearOptions = useMemo(() => {
		const years = new Set<number>(data?.availableYears ?? []);
		if (selectedYear) {
			years.add(Number(selectedYear));
		}
		return Array.from(years).sort((a, b) => b - a);
	}, [data, selectedYear]);

	const handleYearChange = (event: SelectChangeEvent<string>) => {
		setSelectedYear(event.target.value);
	};

	const handleReset = () => {
		setSelectedYear('');
		setSelectedReceiver(null);
		setSelectedCompany(null);
	};

	const handleExportCsv = async () => {
		try {
			setIsExporting(true);
			await statisticsService.exportStatisticsCsv(filters);
			showToast('Statistics exported to CSV successfully.', 'success');
		} catch (error) {
			console.error('Failed to export statistics CSV:', error);
			showToast('Failed to export statistics CSV.', 'error');
		} finally {
			setIsExporting(false);
		}
	};

	const hasActiveFilters = Boolean(selectedYear || selectedReceiver || selectedCompany);

	const kpiCards = [
		{
			label: 'Total Ship Calls',
			value: formatNumber(data?.totalShipCalls ?? 0),
			icon: <DirectionsBoatIcon color="primary" />,
		},
		{
			label: 'Unique Ships',
			value: formatNumber(data?.uniqueShips ?? 0),
			icon: <SailingIcon color="info" />,
		},
		{
			label: 'Recurring Ships (≥ 2)',
			value: formatNumber(data?.recurringShipsCount ?? 0),
			icon: <RepeatIcon color="secondary" />,
		},
		{
			label: 'Total Tonnage (MT)',
			value: formatNumber(data?.totalTonnage ?? 0),
			icon: <ScaleIcon color="success" />,
		},
	];

	return (
		<Box sx={{ width: '100%' }}>
			{/* Filter Bar */}
			<Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
				<Stack
					direction={{ xs: 'column', md: 'row' }}
					spacing={2}
					alignItems={{ xs: 'stretch', md: 'center' }}
					flexWrap="wrap"
					useFlexGap
				>
					<FormControl size="small" sx={{ minWidth: 140 }}>
						<InputLabel id="statistics-year-label">Year</InputLabel>
						<Select
							labelId="statistics-year-label"
							value={selectedYear}
							label="Year"
							onChange={handleYearChange}
						>
							<MenuItem value="">All</MenuItem>
							{yearOptions.map((year) => (
								<MenuItem key={year} value={String(year)}>
									{year}
								</MenuItem>
							))}
						</Select>
					</FormControl>

					<Autocomplete
						size="small"
						options={receiverOptions}
						value={selectedReceiver}
						onChange={(_event, newValue) => setSelectedReceiver(newValue)}
						sx={{ minWidth: 220, flex: { md: '0 1 240px' } }}
						renderInput={(params) => <TextField {...params} label="Receiver" placeholder="All receivers" />}
					/>

					<Autocomplete
						size="small"
						options={companyOptions}
						value={selectedCompany}
						onChange={(_event, newValue) => setSelectedCompany(newValue)}
						sx={{ minWidth: 240, flex: { md: '0 1 260px' } }}
						renderInput={(params) => (
							<TextField {...params} label="Company / Armateur" placeholder="All companies" />
						)}
					/>

					<Box sx={{ flexGrow: 1 }} />

					<Stack direction="row" spacing={1}>
						<Button
							variant="outlined"
							size="small"
							startIcon={<RestartAltIcon />}
							onClick={handleReset}
							disabled={!hasActiveFilters}
						>
							Reset
						</Button>
						<Button
							variant="contained"
							size="small"
							startIcon={isExporting ? <CircularProgress size={16} color="inherit" /> : <DownloadIcon />}
							onClick={handleExportCsv}
							disabled={isExporting || isLoading}
						>
							Export CSV
						</Button>
					</Stack>
				</Stack>
			</Paper>

			{isError && (
				<Alert severity="error" sx={{ mb: 3 }}>
					Failed to load statistics. Please try again.
				</Alert>
			)}

			{isLoading ? (
				<Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
					<CircularProgress />
				</Box>
			) : (
				<>
					{/* KPI Cards */}
					<Grid container spacing={2} sx={{ mb: 3 }}>
						{kpiCards.map((kpi) => (
							<Grid item xs={12} sm={6} md={3} key={kpi.label}>
								<Card variant="outlined" sx={{ height: '100%' }}>
									<CardContent>
										<Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
											<Typography variant="body2" color="text.secondary" fontWeight={500}>
												{kpi.label}
											</Typography>
											{kpi.icon}
										</Stack>
										<Typography variant="h4" fontWeight={700}>
											{kpi.value}
										</Typography>
									</CardContent>
								</Card>
							</Grid>
						))}
					</Grid>

					{/* Horizontal Bar Charts */}
					<Grid container spacing={2} sx={{ mb: 3 }}>
						<Grid item xs={12} md={4}>
							<HorizontalBarChartCard
								title="Activity by Year"
								subtitle="Total tonnage (MT) and calls per year"
								buckets={data?.byYear ?? []}
								barColor="#1976d2"
							/>
						</Grid>
						<Grid item xs={12} md={4}>
							<HorizontalBarChartCard
								title="Top Receivers by Tonnage"
								subtitle="Ranked by total cargo tonnage (MT)"
								buckets={data?.byReceiver ?? []}
								barColor="#2e7d32"
							/>
						</Grid>
						<Grid item xs={12} md={4}>
							<HorizontalBarChartCard
								title="Top Companies / Armateurs by Tonnage"
								subtitle="Ranked by total cargo tonnage (MT)"
								buckets={data?.byCompany ?? []}
								barColor="#ed6c02"
							/>
						</Grid>
					</Grid>

					{/* Consolidated Breakdown Table */}
					<Paper variant="outlined">
						<Box sx={{ p: 2 }}>
							<Typography variant="subtitle1" fontWeight={600}>
								Consolidated Breakdown
							</Typography>
							<Typography variant="caption" color="text.secondary">
								{data?.breakdown.length ?? 0} rows · {formatNumber(data?.totalCargoes ?? 0)} total cargoes
							</Typography>
						</Box>
						<Divider />
						<TableContainer sx={{ maxHeight: 480 }}>
							<Table size="small" stickyHeader>
								<TableHead>
									<TableRow>
										<TableCell sx={{ fontWeight: 600 }}>Year</TableCell>
										<TableCell sx={{ fontWeight: 600 }}>Receiver</TableCell>
										<TableCell sx={{ fontWeight: 600 }}>Company / Armateur</TableCell>
										<TableCell align="right" sx={{ fontWeight: 600 }}>
											Ship Calls
										</TableCell>
										<TableCell align="right" sx={{ fontWeight: 600 }}>
											Cargoes
										</TableCell>
										<TableCell align="right" sx={{ fontWeight: 600 }}>
											Total Tonnage (MT)
										</TableCell>
									</TableRow>
								</TableHead>
								<TableBody>
									{!data || data.breakdown.length === 0 ? (
										<TableRow>
											<TableCell colSpan={6} align="center" sx={{ py: 4 }}>
												<Typography variant="body2" color="text.secondary">
													No breakdown records found for the selected filters.
												</Typography>
											</TableCell>
										</TableRow>
									) : (
										data.breakdown.map((row, index) => (
											<TableRow
												key={`${row.year ?? 'na'}-${row.receiverName}-${row.companyName}-${index}`}
												hover
											>
												<TableCell>{row.year ?? '—'}</TableCell>
												<TableCell>{row.receiverName || '—'}</TableCell>
												<TableCell>{row.companyName || '—'}</TableCell>
												<TableCell align="right">{formatNumber(row.shipCalls)}</TableCell>
												<TableCell align="right">{formatNumber(row.cargoCount)}</TableCell>
												<TableCell align="right" sx={{ fontWeight: 600 }}>
													{formatNumber(row.totalTonnage)}
												</TableCell>
											</TableRow>
										))
									)}
								</TableBody>
							</Table>
						</TableContainer>
					</Paper>
				</>
			)}
		</Box>
	);
};
