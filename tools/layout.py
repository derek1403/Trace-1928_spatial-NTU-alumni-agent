from pathlib import Path
import os
DEV=Path(__file__).resolve().parent.parent
BASE=DEV.parent
SOURCE=DEV/'website'
MODELS=Path(os.environ.get('TRACE_MODELS',BASE.parent/'blender_test')).resolve()
TEST=BASE/'02_本機測試區'
RELEASE=BASE/'03_正式發布區'
ARCHIVE=BASE/'05_版本備份'
