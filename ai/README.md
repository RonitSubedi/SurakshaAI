# SurakshaAI model training

Training happens in **Kaggle Notebooks**, after the mobile app and API are in place. This folder is the project record for that work. It does not contain the CrisisMMD dataset, trained weights, or measured scores.

CrisisMMD v2.0 (CrisisNLP) is a multimodal Twitter crisis dataset. The three tasks for this project are:

1. Informativeness classification
2. Humanitarian classification
3. Damage severity classification

## Kaggle workflow

1. Create a Kaggle notebook with the Python environment and internet access you need.
2. Attach CrisisMMD v2.0 through Kaggle's dataset panel. Do not download it into this repository.
3. Develop in the order of the notebooks in `notebooks/`.
4. Keep preprocessing functions in the notebook until they are stable, then copy the final functions into `preprocessing/` as plain Python modules.
5. When a run is worth keeping, download the Kaggle output and place only the files you intend to archive locally:
   - metrics, classification reports, and confusion-matrix images in `evaluation/` or `results/`
   - exported model files in `exports/`
6. Do not commit dataset files or weight files. The root `.gitignore` and `ai/.gitignore` exclude them.

## Notebook order

| Notebook | Purpose |
| --- | --- |
| `01_data_exploration.ipynb` | Inspect labels, class balance, and text/image fields on Kaggle |
| `02_data_preprocessing.ipynb` | Clean text, align image paths, and build train/validation splits |
| `03_informativeness_classification.ipynb` | Informative vs not informative |
| `04_humanitarian_classification.ipynb` | Humanitarian category |
| `05_damage_severity_classification.ipynb` | Damage severity |
| `06_model_comparison.ipynb` | Compare the three task models with the same metrics |

Each notebook is an outline. Add code and outputs on Kaggle. Do not paste fabricated accuracy or confusion matrices into git.

## Metrics to record later

For each task, store accuracy, precision, recall, F1-score, and the confusion matrix under `evaluation/` (tables or figures) and a short written summary under `results/`. Leave both folders empty of results until a real Kaggle run exists.

## Export and later API use

On Kaggle, save the fitted pipeline with `joblib` or another format you actually trained, then download that file into `exports/` on your machine.

The Node.js API does not load a model yet. When a real export exists, a future backend service can load it from a path outside git (or from object storage) and expose a verification endpoint. Add that service with the export, not before.

Scikit-learn is the planned classical baseline. Deep learning exports, if you train them later, follow the same `exports/` rule.
