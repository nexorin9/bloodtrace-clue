package main

import (
	"fmt"
)

// AddNode adds a node to the graph
func (g *ColdChainGraph) AddNode(node ColdChainNode) {
	g.Nodes = append(g.Nodes, node)
}

// AddEdge adds an edge to the graph
func (g *ColdChainGraph) AddEdge(edge ColdChainEdge) {
	g.Edges = append(g.Edges, edge)
}

// GetNodeByID retrieves a node by its ID
func (g *ColdChainGraph) GetNodeByID(id string) *ColdChainNode {
	for i := range g.Nodes {
		if g.Nodes[i].ID == id {
			return &g.Nodes[i]
		}
	}
	return nil
}

// GetOutgoingEdges gets all edges starting from a node
func (g *ColdChainGraph) GetOutgoingEdges(nodeID string) []ColdChainEdge {
	var edges []ColdChainEdge
	for _, edge := range g.Edges {
		if edge.FromNodeID == nodeID {
			edges = append(edges, edge)
		}
	}
	return edges
}

// GetIncomingEdges gets all edges ending at a node
func (g *ColdChainGraph) GetIncomingEdges(nodeID string) []ColdChainEdge {
	var edges []ColdChainEdge
	for _, edge := range g.Edges {
		if edge.ToNodeID == nodeID {
			edges = append(edges, edge)
		}
	}
	return edges
}

// FindNodeByBagID finds the node associated with a specific blood bag
func (g *ColdChainGraph) FindNodeByBagID(bagID string) *ColdChainNode {
	for _, edge := range g.Edges {
		for _, record := range edge.TemperatureRecords {
			if record.BagID == bagID {
				return g.GetNodeByID(edge.ToNodeID)
			}
		}
	}
	return nil
}

// ValidateGraph checks if the graph is valid
func (g *ColdChainGraph) ValidateGraph() error {
	if len(g.Nodes) == 0 {
		return fmt.Errorf("graph has no nodes")
	}
	if len(g.Edges) == 0 {
		return fmt.Errorf("graph has no edges")
	}

	// Check that all edge references point to existing nodes
	nodeIDs := make(map[string]bool)
	for _, node := range g.Nodes {
		nodeIDs[node.ID] = true
	}

	for _, edge := range g.Edges {
		if !nodeIDs[edge.FromNodeID] {
			return fmt.Errorf("edge references non-existent from node: %s", edge.FromNodeID)
		}
		if !nodeIDs[edge.ToNodeID] {
			return fmt.Errorf("edge references non-existent to node: %s", edge.ToNodeID)
		}
	}

	return nil
}