# Exports

Download trained artifacts from Kaggle into this folder on your machine. Typical files are a `joblib` pipeline for a scikit-learn model, plus the label encoder or class list needed to interpret predictions.

These files stay out of git. When the API is ready to score a report, point a backend environment variable at the export path rather than importing the file into `backend/src`.
