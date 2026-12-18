-- Data tier: runs automatically the first time the PostgreSQL container starts
CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    done BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO tasks (title, done) VALUES
    ('Push project to GitHub', true),
    ('Containerize frontend and backend', true),
    ('Deploy on Minikube', false);
