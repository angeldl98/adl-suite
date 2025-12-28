package embeddings

type Client struct {
    generator Generator
}

func NewClient(generator Generator) *Client {
    return &Client{generator: generator}
}

func (c *Client) Embed(text string) ([]float32, error) {
    if c.generator == nil {
        return []float32{}, nil
    }
    return c.generator.Embed(text)
}
