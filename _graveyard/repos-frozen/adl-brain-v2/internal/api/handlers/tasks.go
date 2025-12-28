package handlers

import (
	"context"
	"encoding/json"
	"net/http"

	"adl-brain-v2/internal/core/taskgraph"
	"adl-brain-v2/pkg/models"
)

func (h *Handler) Tasks(w http.ResponseWriter, r *http.Request) {
	var req models.Graph
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{
			"status": "error",
			"error":  "invalid JSON payload",
		})
		return
	}

	graph, err := toTaskGraph(req)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
		})
		return
	}

	if h.metrics != nil {
		h.metrics.RecordReasoningCall()
	}
	res, err := h.reasoner.ExecuteGraph(context.Background(), graph)
	if h.metrics != nil {
		h.metrics.RecordEvent()
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"status": "error",
			"error":  err.Error(),
			"trace":  res.Trace,
		})
		return
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"status":  "ok",
		"summary": res.Summary,
		"trace":   res.Trace,
		"graph":   req,
	})
}

func toTaskGraph(g models.Graph) (taskgraph.Graph, error) {
	nodes := make([]taskgraph.Node, 0, len(g.Tasks))
	for _, t := range g.Tasks {
		nodes = append(nodes, taskgraph.Node{
			ID:           t.ID,
			Action:       t.Action,
			Dependencies: t.Needs,
		})
	}
	out := taskgraph.Graph{Nodes: nodes}
	if err := out.Validate(); err != nil {
		return taskgraph.Graph{}, err
	}
	return out, nil
}

func toModelGraph(g taskgraph.Graph) models.Graph {
	tasks := make([]models.Task, 0, len(g.Nodes))
	for _, n := range g.Nodes {
		tasks = append(tasks, models.Task{
			ID:     n.ID,
			Action: n.Action,
			Needs:  n.Dependencies,
		})
	}
	return models.Graph{Tasks: tasks}
}
