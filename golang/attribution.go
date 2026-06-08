package main

import (
	"fmt"
	"encoding/json"
)

// AttributionAnalyzer performs cold chain break attribution analysis
type AttributionAnalyzer struct {
	Graph *ColdChainGraph
}

// NewAttributionAnalyzer creates a new AttributionAnalyzer
func NewAttributionAnalyzer(graph *ColdChainGraph) *AttributionAnalyzer {
	return &AttributionAnalyzer{Graph: graph}
}

// Analyze performs attribution analysis for a specific blood bag
func (a *AttributionAnalyzer) Analyze(bagID string) (*AttributionResult, error) {
	// Find the breakpoint
	breakpoint, err := a.Graph.FindBreakpoint(bagID)
	if err != nil {
		return nil, err
	}

	// Get the node name
	node := a.Graph.GetNodeByID(breakpoint.NodeID)
	nodeName := breakpoint.NodeName
	if node != nil {
		nodeName = node.Name
	}

	// Calculate duration
	var duration int
	for _, edge := range a.Graph.Edges {
		if edge.ToNodeID == breakpoint.NodeID {
			duration = CalculateDuration(edge.TemperatureRecords, bagID)
			break
		}
	}

	// Determine affected range based on node type
	affectedRange := a.determineAffectedRange(breakpoint.NodeType)

	result := &AttributionResult{
		BagID:            bagID,
		BreakNodeID:      breakpoint.NodeID,
		BreakNodeName:    nodeName,
		BreakTime:        breakpoint.Timestamp,
		BreakTemperature: breakpoint.Temperature,
		DurationMinutes:  duration,
		AffectedRange:    affectedRange,
	}

	return result, nil
}

// determineAffectedRange determines the affected range based on node type
func (a *AttributionAnalyzer) determineAffectedRange(nodeType string) string {
	switch nodeType {
	case "blood_bank":
		return "Blood Bank - Entire Batch"
	case "transport":
		return "In Transit"
	case "ward":
		return "Ward - Single Patient"
	case "patient":
		return "Patient - Single Unit"
	default:
		return "Unknown Range"
	}
}

// AnalyzeMultipleBags analyzes multiple bags and returns results
func (a *AttributionAnalyzer) AnalyzeMultipleBags(bagIDs []string) ([]AttributionResult, error) {
	var results []AttributionResult

	for _, bagID := range bagIDs {
		result, err := a.Analyze(bagID)
		if err != nil {
			// Skip bags that can't be analyzed
			continue
		}
		results = append(results, *result)
	}

	return results, nil
}

// ToJSON converts attribution result to JSON string
func (r *AttributionResult) ToJSON() (string, error) {
	data, err := json.MarshalIndent(r, "", "  ")
	if err != nil {
		return "", fmt.Errorf("failed to marshal result: %w", err)
	}
	return string(data), nil
}