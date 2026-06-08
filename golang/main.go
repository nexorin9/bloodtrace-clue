package main

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strings"
)

func main() {
	// Read JSON input from stdin
	inputData, err := io.ReadAll(os.Stdin)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error reading input: %v\n", err)
		os.Exit(1)
	}

	// Parse input
	var input InputData
	if err := json.Unmarshal(inputData, &input); err != nil {
		// Try to parse as just graph for simpler cases
		var simpleInput struct {
			Graph     ColdChainGraph `json:"graph"`
			TargetBag string         `json:"target_bag"`
		}
		if err2 := json.Unmarshal(inputData, &simpleInput); err2 != nil {
			fmt.Fprintf(os.Stderr, "Error parsing input JSON: %v\n", err)
			os.Exit(1)
		}
		input.Graph = simpleInput.Graph
		input.TargetBag = simpleInput.TargetBag
	}

	// Validate graph
	if err := input.Graph.ValidateGraph(); err != nil {
		fmt.Fprintf(os.Stderr, "Invalid graph: %v\n", err)
		os.Exit(1)
	}

	// Create analyzer and run attribution
	analyzer := NewAttributionAnalyzer(&input.Graph)

	// Support multiple bag IDs (comma-separated)
	bagIDs := strings.Split(input.TargetBag, ",")
	var results []AttributionResult

	for _, bagID := range bagIDs {
		bagID = strings.TrimSpace(bagID)
		if bagID == "" {
			continue
		}

		result, err := analyzer.Analyze(bagID)
		if err != nil {
			// Output error as JSON for easier parsing
			errorResult := struct {
				Error string `json:"error"`
				BagID string `json:"bag_id"`
			}{
				Error: err.Error(),
				BagID: bagID,
			}
			errJSON, _ := json.Marshal(errorResult)
			fmt.Println(string(errJSON))
			continue
		}
		results = append(results, *result)
	}

	// Output results
	if len(results) == 0 {
		fmt.Println("[]")
		return
	}

	if len(results) == 1 {
		output, err := results[0].ToJSON()
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error serializing result: %v\n", err)
			os.Exit(1)
		}
		fmt.Println(output)
		return
	}

	// Multiple results
	output, err := json.MarshalIndent(results, "", "  ")
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error serializing results: %v\n", err)
		os.Exit(1)
	}
	fmt.Println(string(output))
}