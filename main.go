package main

import (
	"log"

	"komra/internal/app"
)

func main() {
	application, err := app.New(assets)
	if err != nil {
		log.Fatal(err)
	}

	if err := application.Run(); err != nil {
		log.Fatal(err)
	}
}
