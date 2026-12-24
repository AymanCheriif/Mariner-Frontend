export interface StatBucketDTO {
	label: string;
	shipCalls: number;
	cargoCount: number;
	totalTonnage: number;
}

export interface StatBreakdownRowDTO {
	year: number | null;
	receiverName: string;
	companyName: string;
	shipCalls: number;
	cargoCount: number;
	totalTonnage: number;
}

export interface ShipStatisticsDTO {
	totalShipCalls: number;
	uniqueShips: number;
	recurringShipsCount: number;
	totalCargoes: number;
	totalTonnage: number;
	availableYears: number[];
	byYear: StatBucketDTO[];
	byReceiver: StatBucketDTO[];
	byCompany: StatBucketDTO[];
	breakdown: StatBreakdownRowDTO[];
}

export interface StatisticsFilters {
	year?: number;
	receiverName?: string;
	company?: string;
	dateFrom?: string;
	dateTo?: string;
}
