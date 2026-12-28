# The voice of /men (README.md). Everything it hears and says with is fetched here, at fixed versions; nothing is fetched once it runs.
FROM rust:1-bookworm AS ears
ARG TINYASR=39021c5372df3d311c9968583c60331e03ab097b
RUN git init -q /src && cd /src && git remote add origin https://github.com/dkaraush/tinyasr \
 && git -c protocol.version=2 fetch -q --depth 1 --filter=blob:none origin $TINYASR \
 && git sparse-checkout set --no-cone /src /include /Cargo.toml /LICENSE /README.md /models/uz.tzf.gz /models/silero_vad.onnx.gz \
 && git checkout -q FETCH_HEAD
RUN cd /src && cargo rustc --release --features c-api --crate-type cdylib \
 && mkdir /ears && cp target/release/libtinyasr.so LICENSE /ears/ && cp models/*.gz /ears/ && gunzip /ears/*.gz

FROM python:3.13-slim-bookworm AS voice
RUN pip install --no-cache-dir huggingface-hub==2.8.0 onnx==1.24.0 gapiring==0.2.1 onnxruntime==1.32.0 numpy==2.5.5
ARG GAPIRING=6d66dbee4024c3a04b0ef7c74f035ff06251d758
RUN hf download islomov/gapi-uz-gapiring-v2 --revision $GAPIRING --include 'large/*_int8.onnx' --include large/bundle.json --include large/tokenizer.json --include large/voices/m1.npy --local-dir /voice && rm -rf /voice/.cache
COPY speech.py .
RUN python speech.py widen

FROM python:3.13-slim-bookworm
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --from=ears /ears ears
COPY --from=voice /voice /voice
COPY app.py body.py speech.py before.npy test_app.py persona.txt facts.txt looks.json body.json ./
RUN python -m unittest -q test_app
# Where the look is kept: a volume that is laid here takes its owner from it.
RUN install -d -o nobody /looks
USER nobody
ENV PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1
EXPOSE 8080
HEALTHCHECK --start-period=60s CMD python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8080/health', timeout=4)"
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
