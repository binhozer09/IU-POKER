FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt
COPY engine.py server.py ./
ENV PORT=8080
CMD ["python", "server.py"]
