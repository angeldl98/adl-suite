package embeddings

type Cache struct {
    data map[string][]float32
}

func NewCache() *Cache {
    return &Cache{data: map[string][]float32{}}
}

func (c *Cache) Get(key string) ([]float32, bool) {
    v, ok := c.data[key]
    return v, ok
}

func (c *Cache) Set(key string, value []float32) {
    c.data[key] = value
}
