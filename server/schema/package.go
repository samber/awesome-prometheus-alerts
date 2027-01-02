// Package schema holds the SQL files that create the database.
package schema

import "embed"

// Files are the SQL files, applied in lexical order.
//
//go:embed *.sql
var Files embed.FS
