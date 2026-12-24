import { useQuery } from '@tanstack/react-query';
import { IQueryDescriptor } from '~hooks/types';
import { statisticsService, ShipStatisticsDTO, StatisticsFilters } from '~services/statistics';

export const shipStatisticsQueryKey = () => ['shipStatistics'] as const;

export const useGetShipStatistics = (filters: StatisticsFilters = {}): IQueryDescriptor<ShipStatisticsDTO> => {
	const { data, isPending, isSuccess, isError } = useQuery({
		queryFn: () => statisticsService.getStatistics(filters),
		queryKey: [...shipStatisticsQueryKey(), filters],
	});

	return { data, isLoading: isPending, isSuccess, isError };
};
