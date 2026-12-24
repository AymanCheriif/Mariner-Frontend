import { apiClient } from '~helpers';
import { API_ENDPOINTS } from '~services/urls';
import { ShipStatisticsDTO, StatisticsFilters } from './types';

const cleanFilters = (filters?: StatisticsFilters): Record<string, string | number> => {
	if (!filters) {
		return {};
	}

	return Object.fromEntries(
		Object.entries(filters).filter(([, value]) => value !== undefined && value !== '')
	) as Record<string, string | number>;
};

const getStatistics = async (filters?: StatisticsFilters): Promise<ShipStatisticsDTO> => {
	const params = cleanFilters(filters);
	return apiClient.get<ShipStatisticsDTO>(`${API_ENDPOINTS.CreateShip}/statistics`, { params });
};

const exportStatisticsCsv = async (filters?: StatisticsFilters): Promise<void> => {
	const params = cleanFilters(filters);
	const blobData = await apiClient.get<Blob>(`${API_ENDPOINTS.CreateShip}/statistics/export-csv`, {
		params,
		responseType: 'blob',
	});

	const blob = new Blob([blobData], { type: 'text/csv;charset=utf-8;' });
	const url = window.URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.setAttribute('download', 'mariner_statistics.csv');
	document.body.appendChild(link);
	link.click();
	link.remove();
	window.URL.revokeObjectURL(url);
};

export const statisticsService = {
	getStatistics,
	exportStatisticsCsv,
};
