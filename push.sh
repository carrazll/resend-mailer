#!/bin/bash

# 显示当前状态
git status

# 添加所有更改
git add .

# 获取用户输入的commit信息
read -p "请输入你的commit信息: " commit_message

# 提交更改
git commit -m "$commit_message"

# 推送到远程main分支
git push origin main