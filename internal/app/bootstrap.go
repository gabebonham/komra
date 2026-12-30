package app

import (
	"embed"
)

func New(assets embed.FS) (*App, error) {
	wailsApp := createWailsApplication(assets)

	return &App{
		wails: wailsApp,
	}, nil
}
