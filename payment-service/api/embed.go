// Package api nhúng đặc tả OpenAPI để phục vụ tại GET /openapi.yaml.
package api

import _ "embed"

//go:embed openapi.yaml
var OpenAPISpec []byte
