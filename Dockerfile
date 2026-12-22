# 프론트엔드 이미지: Vite 빌드 결과를 nginx 로 서빙 (내부 포트 80, nginx.conf 적용)
# 빌드 컨텍스트는 저장소 루트. backend 의 compose 파일이 빌드.

# [1] 빌드 단계
FROM node:22-alpine AS build
WORKDIR /app
# 의존성 레이어 캐시: 소스보다 먼저 복사
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# [2] 서빙 단계
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
