package embeddings

type Generator interface {
    Embed(text string) ([]float32, error)
}
