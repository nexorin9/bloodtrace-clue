package main

// ColdChainNode represents a node in the cold chain (blood bank, ward, patient)
type ColdChainNode struct {
	ID string `json:"id"`
	Name     string `json:"name"`
	Type     string `json:"type"` // "blood_bank", "ward", "patient"
	Location string `json:"location"`
}

// TemperatureRecord represents a temperature reading from IoT sensor
type TemperatureRecord struct {
	BagID     string  `json:"bag_id"`
	SensorID  string `json:"sensor_id"`
	Temperature float64 `json:"temperature"`
	Timestamp string  `json:"timestamp"`
	Location string  `json:"location"`
}

// ColdChainEdge represents a connection between two nodes with temperature data
type ColdChainEdge struct {
	FromNodeID string              `json:"from_node_id"`
	ToNodeID      string              `json:"to_node_id"`
	TemperatureRecords []TemperatureRecord `json:"temperature_records"`
}

// ColdChainGraph represents the entire cold chain graph
type ColdChainGraph struct {
	Nodes []ColdChainNode   `json:"nodes"`
	Edges []ColdChainEdge   `json:"edges"`
}

// AttributionResult represents the result of cold chain break attribution
type AttributionResult struct {
	BagID           string  `json:"bag_id"`
	BreakNodeID string  `json:"break_node_id"`
	BreakNodeName   string  `json:"break_node_name"`
	BreakTime       string  `json:"break_time"`
	BreakTemperature float64 `json:"break_temperature"`
	DurationMinutes int `json:"duration_minutes"`
	AffectedRange   string  `json:"affected_range"`
}

// InputData represents the JSON input for the engine
type InputData struct {
	Graph ColdChainGraph `json:"graph"`
	TargetBag string `json:"target_bag"`
}