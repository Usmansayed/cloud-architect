provider "aws" {
  region = "us-east-1"
}

# Intentionally insecure S3 bucket — no encryption, no versioning, no logging
resource "aws_s3_bucket" "demo" {
  bucket = "wara-demo-bucket-2026"
}

# EC2 instance without encryption, no monitoring, public by default
resource "aws_instance" "web" {
  ami           = "ami-0c55b159cbfafe1f0"
  instance_type = "t3.medium"

  tags = {
    Name = "wara-demo-web"
  }
}

# RDS without encryption, multi-AZ, or backup
resource "aws_db_instance" "app_db" {
  engine              = "postgres"
  engine_version      = "15.4"
  instance_class      = "db.t3.micro"
  allocated_storage   = 20
  skip_final_snapshot = true
  publicly_accessible = true

  tags = {
    Name = "wara-demo-db"
  }
}

# Security group with overly permissive ingress
resource "aws_security_group" "wide_open" {
  name        = "wara-demo-sg"
  description = "Demo security group - intentionally insecure"

  ingress {
    from_port   = 0
    to_port     = 65535
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
