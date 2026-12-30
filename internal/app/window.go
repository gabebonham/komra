package app

import (
	"embed"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func createWailsApplication(assets embed.FS) *application.App {
	wails := application.New(application.Options{
		Name: "Komra",
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
	})
	wails.Window.NewWithOptions(
		application.WebviewWindowOptions{
			Title:          "Komra",
			Width:          1000,
			Height:         600,
			Frameless:      true,
			BackgroundType: application.BackgroundTypeTransparent,

			BackgroundColour: application.NewRGBA(0, 0, 0, 0),
			Windows: application.WindowsWindow{

				NonClientRegionSupport:            true,
				DisableFramelessWindowDecorations: true,
			},
			URL: "/",
		},
	)
	return wails
}
