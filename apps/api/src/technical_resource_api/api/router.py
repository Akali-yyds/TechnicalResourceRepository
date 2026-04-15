from fastapi import APIRouter

from technical_resource_api.api.routes.admin import router as admin_router
from technical_resource_api.api.routes.auth import router as auth_router
from technical_resource_api.api.routes.imports import router as imports_router
from technical_resource_api.api.routes.library import router as library_router
from technical_resource_api.api.routes.review import router as review_router
from technical_resource_api.api.routes.resources import router as resources_router
from technical_resource_api.api.routes.tags import router as tags_router

api_router = APIRouter(prefix="/api")
api_router.include_router(admin_router)
api_router.include_router(auth_router)
api_router.include_router(imports_router)
api_router.include_router(library_router)
api_router.include_router(review_router)
api_router.include_router(resources_router)
api_router.include_router(tags_router)
