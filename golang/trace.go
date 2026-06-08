package main

import (
	"fmt"
	"time"
)

// TemperatureThreshold defines the maximum allowed temperature for blood products (in Celsius)
const TemperatureThreshold = 6.0

// TraceResult represents a node in the trace path from patient back to blood bank
type TraceResult struct {
	NodeID       string  `json:"node_id"`
	NodeName     string  `json:"node_name"`
	NodeType     string  `json:"node_type"`
	Temperature float64 `json:"temperature"`
	Timestamp   string  `json:"timestamp"`
	IsBreak bool    `json:"is_break"`
}

// TraceChain traces the cold chain from end (patient) back to the start (blood bank)
func (g *ColdChainGraph) TraceChain(bagID string) ([]TraceResult, error) {
	// Find the end node (patient) that received this bag
	var endNode *ColdChainNode

	for _, edge := range g.Edges {
		for _, record := range edge.TemperatureRecords {
			if record.BagID == bagID {
				endNode = g.GetNodeByID(edge.ToNodeID)
				break
			}
		}
		if endNode != nil {
			break
		}
	}

	if endNode == nil {
		return nil, fmt.Errorf("bag %s not found in any temperature record", bagID)
	}

	// Build trace path from end to start
	var tracePath []TraceResult
	currentNodeID := endNode.ID

	for {
		node := g.GetNodeByID(currentNodeID)
		if node == nil {
			break
		}

		// Get incoming edge to this node
		incomingEdges := g.GetIncomingEdges(currentNodeID)
		if len(incomingEdges) == 0 {
			break
		}

		// Use the first incoming edge (should be the one with our bag)
		edge := incomingEdges[0]

		// Find temperature record for this bag
		var temp float64 = 0
		var ts string = ""
		for _, record := range edge.TemperatureRecords {
			if record.BagID == bagID {
				temp = record.Temperature
				ts = record.Timestamp
				break
			}
		}

		isBreak := temp > TemperatureThreshold
		tracePath = append(tracePath, TraceResult{
			NodeID:       node.ID,
			NodeName:     node.Name,
			NodeType:     node.Type,
			Temperature: temp,
			Timestamp:   ts,
			IsBreak:     isBreak,
		})

		// Move to previous node
		currentNodeID = edge.FromNodeID

		// If we've reached blood bank type, we're done
		if node.Type == "blood_bank" {
			break
		}
	}

	return tracePath, nil
}

// FindBreakpoint finds the first node where temperature exceeded threshold
func (g *ColdChainGraph) FindBreakpoint(bagID string) (*TraceResult, error) {
	trace, err := g.TraceChain(bagID)
	if err != nil {
		return nil, err
	}

	for i := len(trace) - 1; i >= 0; i-- {
		if trace[i].IsBreak {
			return &trace[i], nil
		}
	}

	return nil, fmt.Errorf("no breakpoint found for bag %s", bagID)
}

// CalculateDuration calculates how long the temperature was above threshold
func CalculateDuration(records []TemperatureRecord, bagID string) int {
	if len(records) < 2 {
		return 0
	}

	var firstTime, lastTime time.Time
	found := false

	for _, record := range records {
		if record.BagID == bagID && record.Temperature > TemperatureThreshold {
			t, err := time.Parse(time.RFC3339, record.Timestamp)
			if err != nil {
				continue
			}
			if !found {
				firstTime = t
				lastTime = t
				found = true
			} else {
				if t.Before(firstTime) {
					firstTime = t
				}
				if t.After(lastTime) {
					lastTime = t
				}
			}
		}
	}

	if !found {
		return 0
	}

	duration := lastTime.Sub(firstTime)
	return int(duration.Minutes())
}