package taskgraph

import "fmt"

type Node struct {
    ID           string
    Action       string
    Dependencies []string
}

type Graph struct {
    Nodes []Node
}

func (g Graph) Validate() error {
    ids := map[string]struct{}{}
    for _, n := range g.Nodes {
        if n.ID == "" {
            return fmt.Errorf("node id required")
        }
        ids[n.ID] = struct{}{}
    }
    // Validar dependencias
    for _, n := range g.Nodes {
        for _, dep := range n.Dependencies {
            if _, ok := ids[dep]; !ok {
                return fmt.Errorf("dependency %s not found for node %s", dep, n.ID)
            }
        }
    }
    return nil
}
