#ifndef PAGE_CACHE_H
#define PAGE_CACHE_H

#include <cstddef>
#include <list>
#include <map>
#include <memory>
#include <mutex>
#include <vector>

class PageCache {
 public:
  explicit PageCache(size_t capacity) : capacity_(capacity) {}

  struct Entry {
    int page_num;
    std::vector<unsigned char> data;
    int width;
    int height;
  };

  bool Get(int page_num, Entry& out) {
    std::lock_guard<std::mutex> lock(mutex_);
    auto it = cache_.find(page_num);
    if (it == cache_.end()) return false;
    lru_.splice(lru_.begin(), lru_, it->second.list_it);
    const ListEntry& le = *it->second.list_it;
    out.page_num = le.page_num;
    out.data = le.data;
    out.width = le.width;
    out.height = le.height;
    return true;
  }

  void Put(int page_num, std::vector<unsigned char> data, int width, int height) {
    std::lock_guard<std::mutex> lock(mutex_);
    auto it = cache_.find(page_num);
    if (it != cache_.end()) {
      lru_.erase(it->second.list_it);
      cache_.erase(it);
    }
    lru_.emplace_front(ListEntry{page_num, std::move(data), width, height});
    CacheEntry ce;
    ce.page_num = page_num;
    ce.list_it = lru_.begin();
    ce.width = width;
    ce.height = height;
    cache_[page_num] = ce;
    while (cache_.size() > capacity_) {
      const ListEntry& last = lru_.back();
      cache_.erase(last.page_num);
      lru_.pop_back();
    }
  }

  size_t Size() const {
    std::lock_guard<std::mutex> lock(mutex_);
    return cache_.size();
  }

  void Clear() {
    std::lock_guard<std::mutex> lock(mutex_);
    cache_.clear();
    lru_.clear();
  }

 private:
  struct ListEntry {
    int page_num;
    std::vector<unsigned char> data;
    int width;
    int height;
  };

  struct CacheEntry {
    int page_num;
    std::list<ListEntry>::iterator list_it;
    int width;
    int height;
  };

  size_t capacity_;
  mutable std::mutex mutex_;
  std::list<ListEntry> lru_;
  std::map<int, CacheEntry> cache_;
};

#endif  // PAGE_CACHE_H