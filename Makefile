.PHONY: dev build test lint typecheck install

dev: ## Start backend (127.0.0.1:3000) and frontend (localhost:5173) together
	@echo "Starting GitSync..."
	@echo "  Frontend: http://localhost:5173"
	@echo "  Backend:  http://127.0.0.1:3000/api/health"
	@npm run dev

install: ## Install workspace dependencies
	npm install

build: ## Build backend and frontend
	npm run build

typecheck: ## Run TypeScript checks in both workspaces
	npm run typecheck

lint: ## Run ESLint
	npm run lint

test: ## Run Vitest suite
	npm test
