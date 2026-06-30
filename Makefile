dev:
	docker-compose -f docker-compose.yml -f docker-compose.dev.yml up

dev-build:
	docker-compose -f docker-compose.yml -f docker-compose.dev.yml up --build

prod:
	docker-compose up --build

down:
	docker-compose -f docker-compose.yml -f docker-compose.dev.yml down

simulate:
	docker-compose -f docker-compose.yml -f docker-compose.dev.yml exec backend npm run simulate

logs:
	docker-compose -f docker-compose.yml -f docker-compose.dev.yml logs -f backend

.PHONY: dev dev-build prod down simulate logs
