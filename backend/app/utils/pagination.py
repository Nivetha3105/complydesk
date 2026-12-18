from math import ceil


def parse_pagination_args(args, default_page_size: int = 20, max_page_size: int = 100):
    try:
        page = max(1, int(args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1

    try:
        page_size = int(args.get("page_size", default_page_size))
        page_size = max(1, min(page_size, max_page_size))
    except (TypeError, ValueError):
        page_size = default_page_size

    return page, page_size


def paginate_query(query, page: int, page_size: int, serializer):
    total = query.count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    total_pages = max(1, ceil(total / page_size)) if page_size else 1
    return {
        "items": [serializer(item) for item in items],
        "pagination": {
            "page": page,
            "page_size": page_size,
            "total": total,
            "total_pages": total_pages,
        },
    }
