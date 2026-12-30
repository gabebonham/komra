package app

import (
	"github.com/wailsapp/wails/v3/pkg/application"
)

type App struct {
	wails *application.App
}

func (a *App) Run() error {
	return a.wails.Run()
}
